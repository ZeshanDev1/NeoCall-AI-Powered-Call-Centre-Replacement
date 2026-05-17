import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import CallHistory from '@/lib/models/CallHistory'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'

type TranscriptTurn = {
  speaker: string
  text: string
  timestamp?: string
}

function normalizePhone(value: string) {
  return (value || '').replace(/\D/g, '')
}

function phonesMatch(a: string, b: string) {
  const na = normalizePhone(a)
  const nb = normalizePhone(b)
  if (!na || !nb) return false
  if (na === nb) return true
  return na.length >= 10 && nb.length >= 10 && na.slice(-10) === nb.slice(-10)
}

function buildLookupQuery(callId: string) {
  const query: Record<string, unknown>[] = [{ callId }, { stream_sid: callId }, { streamSid: callId }]
  if (mongoose.Types.ObjectId.isValid(callId)) {
    query.push({ _id: new mongoose.Types.ObjectId(callId) })
  }
  return { $or: query }
}

function normalizeSpeaker(value: unknown): string {
  const raw = String(value || '').toLowerCase().trim()
  if (!raw) return 'System'
  if (raw.includes('assist') || raw === 'ai' || raw === 'bot') return 'AI'
  if (raw.includes('user') || raw.includes('caller') || raw.includes('customer') || raw === 'human') return 'Caller'
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

function extractTurnsFromArray(turns: any[]): TranscriptTurn[] {
  return turns
    .map((turn) => {
      const speaker =
        turn?.role ||
        turn?.speaker ||
        turn?.who ||
        turn?.author ||
        turn?.from ||
        turn?.participant ||
        'system'

      const text =
        turn?.text ||
        turn?.content ||
        turn?.message ||
        turn?.utterance ||
        turn?.transcript ||
        turn?.response ||
        turn?.value ||
        ''

      const timestamp = turn?.timestamp || turn?.ts || turn?.createdAt || turn?.time || undefined

      return {
        speaker: normalizeSpeaker(speaker),
        text: String(text || '').trim(),
        timestamp: timestamp ? String(timestamp) : undefined,
      }
    })
    .filter((turn) => turn.text.length > 0)
}

function extractTurnsFromTranscriptText(transcript: string): TranscriptTurn[] {
  return transcript
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const aiMatch = line.match(/^AI\s*:\s*(.+)$/i)
      if (aiMatch) {
        return { speaker: 'AI', text: aiMatch[1].trim() }
      }

      const callerMatch = line.match(/^(Caller|Customer|User)\s*:\s*(.+)$/i)
      if (callerMatch) {
        return { speaker: 'Caller', text: callerMatch[2].trim() }
      }

      return { speaker: 'System', text: line }
    })
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) return resolved.error

    const { userId, hasActiveSubscription } = resolved
    const subscriptionError = requireActiveSubscription(hasActiveSubscription)
    if (subscriptionError) return subscriptionError

    const user = await User.findById(userId).select('neoCallPhoneNumber').lean()
    const businessNumber = normalizePhone(String((user as any)?.neoCallPhoneNumber || ''))

    if (!businessNumber) {
      return NextResponse.json({ error: 'Business number not found' }, { status: 400 })
    }

    const { id } = await params
    const callId = decodeURIComponent(String(id || '')).trim()
    if (!callId) {
      return NextResponse.json({ error: 'Invalid call ID' }, { status: 400 })
    }

    const db = mongoose.connection.db
    if (!db) {
      return NextResponse.json({ error: 'Database not ready' }, { status: 500 })
    }

    const projection = {
      _id: 1,
      callId: 1,
      stream_sid: 1,
      streamSid: 1,
      caller_number: 1,
      receiver_number: 1,
      duration_s: 1,
      call_status: 1,
      call_type: 1,
      caller_intent: 1,
      resolution_status: 1,
      started_at_iso: 1,
      createdAt: 1,
      neocall_number: 1,
      turns: 1,
      transcript: 1,
      metrics: 1,
      userId: 1,
      phoneNumber: 1,
      status: 1,
      date: 1,
    }

    const callDoc =
      (await CallHistory.findOne(buildLookupQuery(callId)).select(Object.keys(projection).join(' ')).lean()) ||
      (await db.collection('callhistories').findOne(buildLookupQuery(callId), { projection }))

    if (!callDoc) {
      return NextResponse.json({ error: 'Call not found' }, { status: 404 })
    }

    const docBusinessNumber = normalizePhone(String((callDoc as any).neocall_number || ''))
    const belongsToUser = String((callDoc as any).userId || '') === String(resolved.userId)
    if (!belongsToUser && docBusinessNumber && !phonesMatch(docBusinessNumber, businessNumber)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const rawTurns = Array.isArray((callDoc as any).turns) ? (callDoc as any).turns : []
    let conversation = extractTurnsFromArray(rawTurns)

    if (conversation.length === 0 && typeof (callDoc as any).transcript === 'string') {
      conversation = extractTurnsFromTranscriptText(String((callDoc as any).transcript || ''))
    }

    return NextResponse.json({
      id: String((callDoc as any).callId || (callDoc as any).stream_sid || (callDoc as any).streamSid || callId),
      phoneNumber: String((callDoc as any).caller_number || 'Unknown'),
      receiverNumber: String((callDoc as any).receiver_number || ''),
      status: String((callDoc as any).call_status || 'unknown'),
      callType: String((callDoc as any).call_type || ''),
      callerIntent: String((callDoc as any).caller_intent || ''),
      resolution: String((callDoc as any).resolution_status || ''),
      durationSeconds: Number((callDoc as any).duration_s ?? 0) || 0,
      date: String((callDoc as any).started_at_iso || (callDoc as any).createdAt || ''),
      totalTurns: Number((callDoc as any)?.metrics?.total_turns ?? conversation.length) || 0,
      conversation,
    })
  } catch (error) {
    console.error('Error fetching call details:', error)
    return NextResponse.json({ error: 'Failed to fetch call details' }, { status: 500 })
  }
}
