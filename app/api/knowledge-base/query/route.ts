import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { retrieveRelevantChunks, formatChunksForPrompt } from '@/lib/knowledge/retrieval'
import { generateStrictRagAnswer, RAG_FALLBACK_ANSWER } from '@/lib/knowledge/rag'

/**
 * POST /api/knowledge-base/query
 * Query the knowledge base and retrieve relevant chunks
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload

    const body = await request.json()
    const { query, topK = 5, minScore = 0.7, maxTokens = 3000 } = body

    if (!query || typeof query !== 'string') {
      return NextResponse.json(
        { error: 'Query is required' },
        { status: 400 }
      )
    }

    if (query.length > 1000) {
      return NextResponse.json(
        { error: 'Query too long. Maximum 1000 characters.' },
        { status: 400 }
      )
    }

    const businessId = auth.userId

    // Retrieve relevant chunks scoped to this business only
    const result = await retrieveRelevantChunks(businessId, query, {
      topK,
      minScore,
      maxTokens,
    })

    // Format for LLM context
    const formattedContext = formatChunksForPrompt(result.chunks)
    const ragResult = await generateStrictRagAnswer({
      query,
      chunks: result.chunks,
      formattedContext,
    })

    return NextResponse.json({
      businessId,
      query: result.query,
      answer: ragResult.answer,
      usedFallback: ragResult.usedFallback,
      fallbackMessage: RAG_FALLBACK_ANSWER,
      chunks: result.chunks.map(chunk => ({
        id: chunk.id,
        content: chunk.content,
        score: Math.round(chunk.score * 100) / 100,
        source: chunk.metadata.filename,
      })),
      totalChunks: result.chunks.length,
      totalTokens: result.totalTokens,
      formattedContext,
    })
  } catch (error: any) {
    console.error('Error querying knowledge base:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to query knowledge base' },
      { status: 500 }
    )
  }
}
