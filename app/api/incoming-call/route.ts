import { NextRequest } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import { retrieveRelevantChunks, type RetrievedChunk } from '@/lib/knowledge/retrieval'

const VOICE_RAG_FALLBACK =
  "I'm sorry, I could not find that information in the knowledge source."

function normalizePhone(phone: string): string {
  return (phone || '').replace(/[^\d+]/g, '').trim()
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function voiceResponse(message: string): Response {
  const safeMessage = xmlEscape(message)
  const twiml = `
<Response>
  <Say voice="Polly.Joanna">${safeMessage}</Say>
  <Gather input="speech" action="/api/incoming-call" method="POST" speechTimeout="auto" language="en-US">
    <Say voice="Polly.Joanna">Ask another question.</Say>
  </Gather>
</Response>
`

  return new Response(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  })
}

function extractiveFallbackFromChunks(
  question: string,
  chunks: RetrievedChunk[]
): string {
  if (!chunks.length) {
    return VOICE_RAG_FALLBACK
  }

  const keywords = question
    .toLowerCase()
    .split(/\W+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 3)

  const matchedChunk = chunks.find((chunk) => {
    const content = chunk.content.toLowerCase()
    return keywords.some((keyword) => content.includes(keyword))
  })

  if (matchedChunk) {
    const concise = matchedChunk.content.replace(/\s+/g, ' ').trim()
    return concise.length > 220 ? `${concise.slice(0, 217)}...` : concise
  }

  const top = chunks[0]?.content?.replace(/\s+/g, ' ').trim()
  if (!top) {
    return VOICE_RAG_FALLBACK
  }

  return top.length > 220 ? `${top.slice(0, 217)}...` : top
}

async function resolveBusinessByNumber(numbers: string[]) {
  await dbConnect()

  const normalized = numbers.map(normalizePhone).filter(Boolean)
  if (!normalized.length) {
    return null
  }

  const user = await User.findOne({
    approvalStatus: 'approved',
    neoCallPhoneNumber: { $in: normalized },
  })
    .select('_id businessName')
    .lean()

  return user || null
}

async function classifyIntent(
  message: string
): Promise<'knowledge_question' | 'small_talk' | 'unrelated'> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return 'knowledge_question'
  }

  const prompt = `
Classify the user message into one category:

1. knowledge_question (asking about business services, pricing, hours, support, policies)
2. small_talk (greetings, thanks, casual chat, compliments)
3. unrelated (completely unrelated to the business)

Only respond with the category name.
`

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 10,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
      }),
    })

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }

    const label = data?.choices?.[0]?.message?.content?.trim()

    if (
      label === 'knowledge_question' ||
      label === 'small_talk' ||
      label === 'unrelated'
    ) {
      return label
    }

    return 'knowledge_question'
  } catch {
    return 'knowledge_question'
  }
}

async function rewriteQuery(message: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return message
  }

  const prompt = `
Rewrite the user's message into a clear standalone question
about the business services or information.
Keep meaning the same.
`

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 60,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
      }),
    })

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }

    return data?.choices?.[0]?.message?.content?.trim() || message
  } catch {
    return message
  }
}

async function generateSmallTalkReply(message: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return "You're welcome. If you need any information about our services, just let me know."
  }

  const prompt = `
You are a friendly business phone assistant.
Respond warmly and naturally to the user.
Then gently guide them to ask about company services.
Keep it under 2 short sentences.
`

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.4,
        max_tokens: 80,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
      }),
    })

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }

    return (
      data?.choices?.[0]?.message?.content?.trim() ||
      "You're welcome. If you need information about our services, just ask."
    )
  } catch {
    return "You're welcome. If you need information about our services, just ask."
  }
}

async function buildGroundedAnswer(
  question: string,
  chunks: RetrievedChunk[]
): Promise<string> {
  if (!chunks.length) {
    return "I don't have that information yet, but I'd be happy to help with our services or business details."
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return extractiveFallbackFromChunks(question, chunks)
  }

  const context = chunks
    .map((chunk, index) => `Source ${index + 1}:\n${chunk.content}`)
    .join('\n\n')

  const systemPrompt = `
You are a helpful and conversational customer support voice assistant.

Use the provided sources as primary reference.
If partially relevant, answer using the closest matching information.
If not available, politely say you don’t have that information yet.

Keep response under 2 short sentences.
Be warm and natural, not robotic.
`

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 120,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Question:\n${question}\n\n${context}`,
          },
        ],
      }),
    })

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }

    return (
      data?.choices?.[0]?.message?.content?.trim() ||
      extractiveFallbackFromChunks(question, chunks)
    )
  } catch {
    return extractiveFallbackFromChunks(question, chunks)
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const speechResult = String(formData.get('SpeechResult') || '').trim()

    const toNumber = String(formData.get('To') || '').trim()
    const calledNumber = String(formData.get('Called') || '').trim()

    const business = await resolveBusinessByNumber([toNumber, calledNumber])

    if (!business?._id) {
      return new Response(
        `
<Response>
  <Say voice="Polly.Joanna">${xmlEscape('Business not found for this NeoCall number.')}</Say>
</Response>
`,
        { headers: { 'Content-Type': 'text/xml' } }
      )
    }

    if (!speechResult) {
      return new Response(
        `
<Response>
  <Gather input="speech" action="/api/incoming-call" method="POST" speechTimeout="auto" language="en-US">
    <Say voice="Polly.Joanna">Hello. Please ask your question.</Say>
  </Gather>
</Response>
`,
        { headers: { 'Content-Type': 'text/xml' } }
      )
    }

    const intent = await classifyIntent(speechResult)

    if (intent === 'small_talk') {
      const reply = await generateSmallTalkReply(speechResult)
      return voiceResponse(reply)
    }

    if (intent === 'unrelated') {
      return voiceResponse(
        'I can help with information about our business services. What would you like to know?'
      )
    }

    const rewritten = await rewriteQuery(speechResult)

    const semantic = await retrieveRelevantChunks(business._id.toString(), rewritten, {
      topK: 5,
      minScore: 0.4,
      maxTokens: 2500,
    })

    const answer = await buildGroundedAnswer(rewritten, semantic.chunks)

    return voiceResponse(answer)
  } catch (error) {
    console.error('Incoming call error:', error)

    return new Response(
      `
<Response>
  <Say voice="Polly.Joanna">${xmlEscape(VOICE_RAG_FALLBACK)}</Say>
</Response>
`,
      { headers: { 'Content-Type': 'text/xml' } }
    )
  }
}
