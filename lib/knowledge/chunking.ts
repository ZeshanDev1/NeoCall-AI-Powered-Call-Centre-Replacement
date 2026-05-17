export interface TextChunk {
	content: string
	chunkIndex: number
	tokenCount: number
	startOffset: number
	endOffset: number
}

export interface ChunkingResult {
	chunks: TextChunk[]
	originalLength: number
}

const DEFAULT_MAX_CHARS = 1800
const DEFAULT_OVERLAP_CHARS = 250

function estimateTokenCount(text: string): number {
	const words = text.trim().split(/\s+/).filter(Boolean)
	return Math.max(1, Math.round(words.length * 1.3))
}

function normalizeText(input: string): string {
	return input
		.replace(/\r\n/g, '\n')
		.replace(/\r/g, '\n')
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
}

function splitIntoParagraphs(text: string): string[] {
	return text
		.split(/\n\n+/)
		.map((paragraph) => paragraph.trim())
		.filter(Boolean)
}

function createChunk(
	content: string,
	chunkIndex: number,
	startOffset: number,
	endOffset: number
): TextChunk {
	return {
		content,
		chunkIndex,
		tokenCount: estimateTokenCount(content),
		startOffset,
		endOffset,
	}
}

export function processTextFile(
	text: string,
	_filename = 'document.txt',
	options?: {
		maxChars?: number
		overlapChars?: number
	}
): ChunkingResult {
	const normalized = normalizeText(text)

	if (!normalized) {
		return {
			chunks: [],
			originalLength: text.length,
		}
	}

	const maxChars = Math.max(400, options?.maxChars ?? DEFAULT_MAX_CHARS)
	const overlapChars = Math.max(0, Math.min(maxChars / 2, options?.overlapChars ?? DEFAULT_OVERLAP_CHARS))
	const paragraphs = splitIntoParagraphs(normalized)

	const chunks: TextChunk[] = []
	let chunkBuffer = ''
	let chunkStart = 0
	let currentOffset = 0

	const flushChunk = () => {
		const content = chunkBuffer.trim()
		if (!content) {
			chunkBuffer = ''
			return
		}

		chunks.push(
			createChunk(
				content,
				chunks.length,
				Math.max(0, chunkStart),
				Math.max(chunkStart, chunkStart + content.length)
			)
		)

		if (overlapChars > 0 && content.length > overlapChars) {
			const overlap = content.slice(-overlapChars)
			chunkBuffer = overlap
			chunkStart = Math.max(0, currentOffset - overlap.length)
		} else {
			chunkBuffer = ''
			chunkStart = currentOffset
		}
	}

	for (const paragraph of paragraphs) {
		const piece = chunkBuffer ? `\n\n${paragraph}` : paragraph

		if (!chunkBuffer) {
			chunkStart = currentOffset
		}

		if ((chunkBuffer + piece).length > maxChars && chunkBuffer.length > 0) {
			flushChunk()
		}

		if (paragraph.length > maxChars) {
			let paragraphCursor = 0
			while (paragraphCursor < paragraph.length) {
				const nextCursor = Math.min(paragraphCursor + maxChars, paragraph.length)
				const segment = paragraph.slice(paragraphCursor, nextCursor).trim()

				if (segment) {
					chunks.push(
						createChunk(
							segment,
							chunks.length,
							currentOffset + paragraphCursor,
							currentOffset + nextCursor
						)
					)
				}

				paragraphCursor = nextCursor - overlapChars
				if (paragraphCursor < 0 || paragraphCursor >= nextCursor) {
					paragraphCursor = nextCursor
				}
			}

			chunkBuffer = ''
			currentOffset += paragraph.length + 2
			chunkStart = currentOffset
			continue
		}

		chunkBuffer = chunkBuffer ? `${chunkBuffer}\n\n${paragraph}` : paragraph
		currentOffset += paragraph.length + 2
	}

	flushChunk()

	return {
		chunks,
		originalLength: normalized.length,
	}
}
