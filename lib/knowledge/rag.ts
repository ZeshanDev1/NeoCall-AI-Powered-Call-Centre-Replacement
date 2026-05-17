import { RetrievedChunk } from './retrieval'

export const RAG_FALLBACK_ANSWER = 'Sorry, this information is not available.'

interface GenerateRagAnswerInput {
  query: string
  chunks: RetrievedChunk[]
  formattedContext: string
}

interface GenerateRagAnswerResult {
  answer: string
  usedFallback: boolean
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function splitSentences(content: string): string[] {
  return content
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

function extractiveFallbackFromChunks(query: string, chunks: RetrievedChunk[]): string {
  const normalizedQuery = normalizeWhitespace(query).toLowerCase()
  const queryTerms = Array.from(
    new Set(
      normalizedQuery
        .split(/[^a-zA-Z0-9]+/)
        .map((term) => term.trim())
        .filter((term) => term.length >= 3)
    )
  )

  let bestSentence = ''
  let bestScore = 0

  for (const chunk of chunks) {
    const sentences = splitSentences(chunk.content)

    for (const sentence of sentences) {
      const sentenceLower = sentence.toLowerCase()
      let score = 0

      for (const term of queryTerms) {
        if (new RegExp(`\\b${escapeRegex(term)}\\b`, 'i').test(sentenceLower)) {
          score += 1
        }
      }

      if (score > bestScore) {
        bestScore = score
        bestSentence = sentence
      }
    }
  }

  if (bestScore > 0 && bestSentence) {
    return bestSentence
  }

  return RAG_FALLBACK_ANSWER
}

function parseJsonResponse(raw: string): {
  is_found: boolean
  answer: string
  evidence: string[]
} | null {
  try {
    const parsed = JSON.parse(raw)
    if (
      typeof parsed?.is_found !== 'boolean' ||
      typeof parsed?.answer !== 'string' ||
      !Array.isArray(parsed?.evidence)
    ) {
      return null
    }

    return {
      is_found: parsed.is_found,
      answer: parsed.answer,
      evidence: parsed.evidence.filter((item: unknown) => typeof item === 'string'),
    }
  } catch {
    return null
  }
}

function validateEvidenceAgainstContext(evidence: string[], context: string): boolean {
  const normalizedContext = normalizeWhitespace(context)

  const validEvidence = evidence.filter((snippet) => {
    const normalizedSnippet = normalizeWhitespace(snippet)
    return normalizedSnippet.length >= 8 && normalizedContext.includes(normalizedSnippet)
  })

  return validEvidence.length > 0
}

export async function generateStrictRagAnswer(
  input: GenerateRagAnswerInput
): Promise<GenerateRagAnswerResult> {
  const { query, chunks, formattedContext } = input

  if (!chunks.length || !formattedContext.trim()) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    const answer = extractiveFallbackFromChunks(query, chunks)
    return {
      answer,
      usedFallback: answer === RAG_FALLBACK_ANSWER,
    }
  }

  const model = process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini'

  const systemPrompt = `You are a strict retrieval-augmented QA assistant.
Rules:
1) Answer ONLY using the provided knowledge base context.
2) Do NOT use outside knowledge.
3) If answer is missing in context, respond exactly with: "${RAG_FALLBACK_ANSWER}"
4) Return JSON only with keys: is_found, answer, evidence.
5) evidence must contain exact supporting quotes copied verbatim from context.`

  const userPrompt = `Question:\n${query}\n\nKnowledge Base Context:\n${formattedContext}`

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 350,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })

  if (!response.ok) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  const data = await response.json()
  const rawContent = data?.choices?.[0]?.message?.content

  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  const parsed = parseJsonResponse(rawContent)
  if (!parsed) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  const answer = normalizeWhitespace(parsed.answer)

  if (!parsed.is_found || !answer) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  if (!validateEvidenceAgainstContext(parsed.evidence, formattedContext)) {
    return {
      answer: RAG_FALLBACK_ANSWER,
      usedFallback: true,
    }
  }

  return {
    answer,
    usedFallback: false,
  }
}
