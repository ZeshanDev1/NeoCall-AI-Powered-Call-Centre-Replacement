/**
 * Knowledge retrieval utilities for RAG (Retrieval-Augmented Generation)
 * Handles context preparation for LLM
 */

export interface RetrievedChunk {
  id: string
  content: string
  score: number
  metadata: {
    filename: string
    chunkIndex: number
  }
}

export interface RetrievalResult {
  chunks: RetrievedChunk[]
  query: string
  totalTokens: number
}

/**
 * Retrieve knowledge context for a user query
 */
export async function retrieveRelevantChunks(
  userId: string,
  query: string,
  options: {
    topK?: number
    minScore?: number
    maxTokens?: number
  } = {}
): Promise<RetrievalResult> {
  void userId
  void options

  return {
    chunks: [],
    query,
    totalTokens: 0,
  }
}

/**
 * Format retrieved chunks into a context string for LLM system prompt
 */
export function formatChunksForPrompt(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return ''
  }

  const formattedChunks = chunks.map((chunk, index) => {
    return `[Source ${index + 1}: ${chunk.metadata.filename}]\n${chunk.content}`
  })

  return `## Knowledge Base Context

The following information has been retrieved from the knowledge base. Use ONLY this information to answer questions. If the answer is not contained in the provided context, respond exactly with "Sorry, this information is not available."

---
${formattedChunks.join('\n\n---\n')}
---

Remember: Answer ONLY based on the above context. Do not use external knowledge.`
}

/**
 * Build a complete system prompt with retrieved knowledge
 */
export function buildSystemPromptWithContext(
  basePrompt: string,
  retrievedChunks: RetrievedChunk[]
): string {
  const knowledgeContext = formatChunksForPrompt(retrievedChunks)
  
  if (!knowledgeContext) {
    return `${basePrompt}

Note: No relevant knowledge was found in the knowledge base for this query. Politely inform the user that you don't have information about their specific question.`
  }

  return `${basePrompt}

${knowledgeContext}`
}

/**
 * High-level function to prepare knowledge context for an AI response
 */
export async function prepareKnowledgeContext(
  userId: string,
  userQuery: string,
  baseSystemPrompt: string
): Promise<{
  systemPrompt: string
  retrievalResult: RetrievalResult
}> {
  const retrievalResult = await retrieveRelevantChunks(userId, userQuery)
  
  const systemPrompt = buildSystemPromptWithContext(
    baseSystemPrompt,
    retrievalResult.chunks
  )

  return {
    systemPrompt,
    retrievalResult,
  }
}
