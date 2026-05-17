import { NextRequest, NextResponse } from 'next/server'
import mammoth from 'mammoth'
import dbConnect from '@/lib/mongodb'
import KnowledgeFile from '@/lib/models/KnowledgeFile'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'
import { generateStorageKey, uploadFile } from '@/lib/cloudinary-storage'

export const runtime = 'nodejs'

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024
const ALLOWED_EXTENSIONS = new Set(['txt', 'pdf', 'doc', 'docx'])
const DOCUMENT_EXTRACT_TIMEOUT_MS = 45_000

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
	let timeoutHandle: ReturnType<typeof setTimeout> | null = null

	const timeoutPromise = new Promise<never>((_, reject) => {
		timeoutHandle = setTimeout(() => {
			reject(new Error(`${label} timed out after ${timeoutMs}ms`))
		}, timeoutMs)
	})

	try {
		return await Promise.race([promise, timeoutPromise])
	} finally {
		if (timeoutHandle) {
			clearTimeout(timeoutHandle)
		}
	}
}

function getFileExtension(filename: string): string {
	const dotIndex = filename.lastIndexOf('.')
	if (dotIndex < 0) {
		return ''
	}

	return filename.slice(dotIndex + 1).toLowerCase()
}

function removeDocArtifacts(text: string): string {
	return text
		.replace(/[\u0000-\u001F\u007F-\u009F]+/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
}

function normalizePdfTextResult(result: any): string {
	if (typeof result?.text === 'string' && result.text.trim()) {
		return result.text
	}

	if (Array.isArray(result?.pages)) {
		const text = result.pages
			.map((page: any) => (typeof page?.text === 'string' ? page.text : ''))
			.filter(Boolean)
			.join('\n\n')
			.trim()

		if (text) {
			return text
		}
	}

	return typeof result?.text === 'string' ? result.text : ''
}

function stripHtml(html: string): string {
	return html
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
}

async function extractPdfTextWithEsm(buffer: Buffer): Promise<string> {
	const pdfParseModule: any = await import('pdf-parse')

	if (pdfParseModule?.PDFParse) {
		const parser = new pdfParseModule.PDFParse({ data: buffer })
		try {
			const pdfTextResult = await parser.getText()
			return normalizePdfTextResult(pdfTextResult)
		} finally {
			await parser.destroy()
		}
	}

	const legacyParser =
		typeof pdfParseModule?.default === 'function'
			? pdfParseModule.default
			: typeof pdfParseModule === 'function'
				? pdfParseModule
				: null

	if (!legacyParser) {
		throw new Error('No compatible PDF parser export found')
	}

	const legacyResult = await legacyParser(buffer)
	return normalizePdfTextResult(legacyResult)
}

async function extractPdfTextWithCjs(buffer: Buffer): Promise<string> {
	const { createRequire } = await import('module')
	const requireFromRoot = createRequire(`${process.cwd()}/package.json`)
	const pdfParseModule = requireFromRoot('pdf-parse')
	const PDFParse = pdfParseModule?.PDFParse

	if (!PDFParse) {
		throw new Error('PDF parser module is unavailable')
	}

	const parser = new PDFParse({ data: buffer })
	try {
		const pdfTextResult = await parser.getText()
		return normalizePdfTextResult(pdfTextResult)
	} finally {
		if (typeof parser.destroy === 'function') {
			await parser.destroy()
		}
	}
}

async function extractWordText(buffer: Buffer, extension: string): Promise<string> {
	const raw = await mammoth.extractRawText({ buffer })
	const rawValue = raw.value?.trim() || ''
	if (rawValue) {
		return rawValue
	}

	const html = await mammoth.convertToHtml({ buffer })
	const htmlText = stripHtml(html.value || '')
	if (htmlText) {
		return htmlText
	}

	if (extension === 'doc') {
		const latinText = removeDocArtifacts(buffer.toString('latin1'))
		if (latinText) {
			return latinText
		}
	}

	throw new Error('Could not extract readable text from Word document. Try saving it as .docx and upload again.')
}

async function extractTextFromDocument(
	buffer: Buffer,
	originalName: string,
	mimeType: string
): Promise<string> {
	const extension = getFileExtension(originalName)

	if (extension === 'txt' || mimeType === 'text/plain') {
		return buffer.toString('utf-8')
	}

	if (extension === 'pdf' || mimeType === 'application/pdf') {
		try {
			const text = await extractPdfTextWithEsm(buffer)
			if (text.trim()) {
				return text
			}
			throw new Error('PDF contains no extractable text')
		} catch (esmError: any) {
			try {
				const fallbackText = await extractPdfTextWithCjs(buffer)
				if (fallbackText.trim()) {
					return fallbackText
				}
				throw new Error('PDF contains no extractable text')
			} catch (cjsError: any) {
				const rootMessage = String(cjsError?.message || esmError?.message || 'Unknown PDF parser error')
				throw new Error(`Failed to read PDF content: ${rootMessage}`)
			}
		}
	}

	if (
		extension === 'docx' ||
		mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
	) {
		return extractWordText(buffer, 'docx')
	}

	if (extension === 'doc' || mimeType === 'application/msword') {
		try {
			return extractWordText(buffer, 'doc')
		} catch (wordError: any) {
			const reason = String(wordError?.message || 'Unknown DOC parser error')
			throw new Error(`Failed to read Word content: ${reason}`)
		}
	}

	throw new Error('Unsupported file type. Allowed: .txt, .pdf, .doc, .docx')
}

/**
 * GET /api/knowledge-base
 * List knowledge files for the authenticated customer
 */
export async function GET(request: NextRequest) {
	try {
		const authResult = requireAuth(request)
		if (authResult instanceof NextResponse) {
			return authResult
		}
		const auth = authResult as AuthPayload

		await dbConnect()

		const billingAccess = await resolveCustomerAccess(auth)
		if (billingAccess.error) {
			return billingAccess.error
		}

		const subscriptionError = requireActiveSubscription(
			billingAccess.hasActiveSubscription,
			'Knowledge source upload requires completed payment. Please select or renew a plan in Billing.'
		)
		if (subscriptionError) {
			return subscriptionError
		}

		const user = await User.findById(billingAccess.authRecord.userId).select('approvalStatus').lean()
		if (!user || user.approvalStatus !== 'approved') {
			return NextResponse.json(
				{
					error: 'Knowledge source upload is locked until your business profile is approved by admin',
				},
				{ status: 403 }
			)
		}

		const files = await KnowledgeFile.find({
			userId: billingAccess.userId,
		})
			.sort({ createdAt: -1 })
			.lean()

		return NextResponse.json({
			files: files.map((file: any) => ({
				id: file._id.toString(),
				filename: file.originalName || file.filename,
				size: file.size,
				status: file.status,
				errorMessage: file.errorMessage,
				createdAt: file.createdAt,
				updatedAt: file.updatedAt,
			})),
		})
	} catch (error) {
		console.error('Error fetching knowledge source files:', error)
		return NextResponse.json(
			{ error: 'Failed to fetch knowledge source files' },
			{ status: 500 }
		)
	}
}

/**
 * POST /api/knowledge-base
 * Upload and process a knowledge file
 */
export async function POST(request: NextRequest) {
	try {
		const startedAt = Date.now()
		const logStep = (step: string) => {
			console.info(`[knowledge-upload] ${step} (+${Date.now() - startedAt}ms)`)
		}

		logStep('request received')
		const authResult = requireAuth(request)
		if (authResult instanceof NextResponse) {
			logStep('auth failed')
			return authResult
		}
		const auth = authResult as AuthPayload
		logStep(`auth ok for user ${auth.userId}`)

		await dbConnect()
		logStep('db connected')

		const billingAccess = await resolveCustomerAccess(auth)
		if (billingAccess.error) {
			logStep('billing access failed')
			return billingAccess.error
		}
		logStep('billing access ok')

		const subscriptionError = requireActiveSubscription(
			billingAccess.hasActiveSubscription,
			'Knowledge source upload requires completed payment. Please select or renew a plan in Billing.'
		)
		if (subscriptionError) {
			return subscriptionError
		}

		const user = await User.findById(billingAccess.authRecord.userId).select('approvalStatus').lean()
		if (!user || user.approvalStatus !== 'approved') {
			return NextResponse.json(
				{
					error: 'Knowledge source upload is locked until your business profile is approved by admin',
				},
				{ status: 403 }
			)
		}

		const formData = await request.formData()
		const file = formData.get('file')

		if (!(file instanceof File)) {
			return NextResponse.json(
				{ error: 'File is required' },
				{ status: 400 }
			)
		}

		const extension = getFileExtension(file.name)
		if (!ALLOWED_EXTENSIONS.has(extension)) {
			return NextResponse.json(
				{ error: 'Unsupported file type. Allowed: .txt, .pdf, .doc, .docx' },
				{ status: 400 }
			)
		}

		if (file.size > MAX_FILE_SIZE_BYTES) {
			return NextResponse.json(
				{ error: 'File too large. Maximum size: 5MB' },
				{ status: 400 }
			)
		}

		const arrayBuffer = await file.arrayBuffer()
		const fileBuffer = Buffer.from(arrayBuffer)
		const mimeType = file.type || 'application/octet-stream'

		const customerUserId = billingAccess.userId.toString()
		const storageKey = generateStorageKey(customerUserId, file.name)

		const knowledgeFile = await KnowledgeFile.create({
			userId: billingAccess.userId,
			filename: file.name,
			originalName: file.name,
			mimeType,
			size: file.size,
			storageProvider: 'cloudinary',
			storageKey: storageKey,
			cloudinaryPublicId: storageKey,
			status: 'processing',
		})
		logStep(`knowledge file row created ${knowledgeFile._id.toString()}`)

		try {
			logStep('starting cloudinary upload + text extraction')
			const [storageResult] = await Promise.all([
				uploadFile(storageKey, fileBuffer, mimeType),
				withTimeout(
					extractTextFromDocument(fileBuffer, file.name, mimeType),
					DOCUMENT_EXTRACT_TIMEOUT_MS,
					'PDF/document text extraction'
				),
			])
			logStep('cloudinary upload + text extraction done')

			knowledgeFile.status = 'ready'
			knowledgeFile.errorMessage = undefined
			knowledgeFile.storageProvider = storageResult.provider
			knowledgeFile.storageKey = storageResult.key
			knowledgeFile.storageUrl = storageResult.url
			if (storageResult.provider === 'cloudinary') {
				knowledgeFile.cloudinaryPublicId = storageResult.key
				knowledgeFile.cloudinaryUrl = storageResult.url
			}
			await knowledgeFile.save()
			logStep('knowledge file marked ready')

			return NextResponse.json({
				message: 'File uploaded successfully',
				file: {
					id: knowledgeFile._id.toString(),
					filename: knowledgeFile.originalName,
					size: knowledgeFile.size,
					status: knowledgeFile.status,
					createdAt: knowledgeFile.createdAt,
					updatedAt: knowledgeFile.updatedAt,
				},
			})
		} catch (processingError: any) {
			console.error('[knowledge-upload] processing error:', processingError)
			knowledgeFile.status = 'error'
			knowledgeFile.errorMessage = processingError?.message || 'Failed to process uploaded file'
			await knowledgeFile.save()
			logStep('knowledge file marked error')

			return NextResponse.json(
				{ error: knowledgeFile.errorMessage },
				{ status: 400 }
			)
		}
	} catch (error) {
		console.error('Error uploading knowledge file:', error)
		return NextResponse.json(
			{ error: 'Failed to upload knowledge file' },
			{ status: 500 }
		)
	}
}
