const DEFAULT_EMBEDDING_DIM = 1536
const OPENAI_EMBEDDINGS_TIMEOUT_MS = 20_000
const OPENAI_EMBEDDINGS_BATCH_SIZE = Number(process.env.OPENAI_EMBEDDINGS_BATCH_SIZE || '64')

export interface EmbeddingResult {
	embedding: number[]
	model: string
	tokenCount: number
}

function estimateTokenCount(text: string): number {
	return Math.max(1, Math.ceil(text.length / 4))
}

function normalizeVectorLength(vector: number[], dim: number = DEFAULT_EMBEDDING_DIM): number[] {
	if (vector.length === dim) {
		return vector
	}

	if (vector.length > dim) {
		return vector.slice(0, dim)
	}

	return [...vector, ...new Array(dim - vector.length).fill(0)]
}

function deterministicEmbedding(text: string, dim: number = DEFAULT_EMBEDDING_DIM): number[] {
	const vector = new Array(dim).fill(0)

	for (let index = 0; index < text.length; index++) {
		const charCode = text.charCodeAt(index)
		vector[index % dim] += ((charCode % 127) - 63) / 127
	}

	const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1
	return vector.map((value) => value / magnitude)
}

async function fetchOpenAIEmbeddings(input: string[]): Promise<number[][]> {
	const apiKey = process.env.OPENAI_API_KEY
	if (!apiKey) {
		throw new Error('OPENAI_API_KEY is not configured')
	}

	const controller = new AbortController()
	const timeoutHandle = setTimeout(() => controller.abort(), OPENAI_EMBEDDINGS_TIMEOUT_MS)

	let response: Response
	try {
		response = await fetch('https://api.openai.com/v1/embeddings', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model: 'text-embedding-3-small',
				input,
			}),
			signal: controller.signal,
		})
	} catch (error: any) {
		if (error?.name === 'AbortError') {
			throw new Error(`OpenAI embeddings request timed out after ${OPENAI_EMBEDDINGS_TIMEOUT_MS}ms`)
		}
		throw error
	} finally {
		clearTimeout(timeoutHandle)
	}

	if (!response.ok) {
		const message = await response.text()
		throw new Error(`OpenAI embeddings failed (${response.status}): ${message}`)
	}

	const payload = await response.json()
	const data = Array.isArray(payload?.data) ? payload.data : []

	return data.map((item: any) => normalizeVectorLength(Array.isArray(item?.embedding) ? item.embedding : []))
}

export async function generateEmbedding(text: string): Promise<EmbeddingResult> {
	const normalizedText = (text || '').trim()

	if (!normalizedText) {
		return {
			embedding: deterministicEmbedding('empty'),
			model: 'deterministic-fallback',
			tokenCount: 1,
		}
	}

	try {
		const [embedding] = await fetchOpenAIEmbeddings([normalizedText])

		return {
			embedding: embedding || deterministicEmbedding(normalizedText),
			model: 'text-embedding-3-small',
			tokenCount: estimateTokenCount(normalizedText),
		}
	} catch {
		return {
			embedding: deterministicEmbedding(normalizedText),
			model: 'deterministic-fallback',
			tokenCount: estimateTokenCount(normalizedText),
		}
	}
}

export async function generateEmbeddingsBatch(texts: string[]): Promise<{ embeddings: EmbeddingResult[] }> {
	const normalizedTexts = texts.map((text) => (text || '').trim())
	if (normalizedTexts.length === 0) {
		return { embeddings: [] }
	}

	try {
		const vectors: number[][] = []
		for (let offset = 0; offset < normalizedTexts.length; offset += OPENAI_EMBEDDINGS_BATCH_SIZE) {
			const batch = normalizedTexts.slice(offset, offset + OPENAI_EMBEDDINGS_BATCH_SIZE)
			const batchVectors = await fetchOpenAIEmbeddings(batch)
			vectors.push(...batchVectors)
		}

		return {
			embeddings: normalizedTexts.map((text, index) => ({
				embedding: vectors[index] || deterministicEmbedding(text),
				model: 'text-embedding-3-small',
				tokenCount: estimateTokenCount(text),
			})),
		}
	} catch {
		return {
			embeddings: normalizedTexts.map((text) => ({
				embedding: deterministicEmbedding(text),
				model: 'deterministic-fallback',
				tokenCount: estimateTokenCount(text),
			})),
		}
	}
}

export function cosineSimilarity(left: number[], right: number[]): number {
	const maxLength = Math.max(left.length, right.length)
	if (maxLength === 0) {
		return 0
	}

	let dot = 0
	let leftMagnitude = 0
	let rightMagnitude = 0

	for (let index = 0; index < maxLength; index++) {
		const leftValue = left[index] || 0
		const rightValue = right[index] || 0
		dot += leftValue * rightValue
		leftMagnitude += leftValue * leftValue
		rightMagnitude += rightValue * rightValue
	}

	const denominator = Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude)
	if (!denominator) {
		return 0
	}

	return dot / denominator
}
