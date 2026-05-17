import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/authMiddleware'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import { resolveCustomerAccess } from '@/lib/subscription'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function buildEndpoints(baseUrl: string, callId: string) {
  const encoded = encodeURIComponent(callId)
  return [
    `${baseUrl}/api/transcript?callId=${encoded}`,
    `${baseUrl}/api/transcripts?callId=${encoded}`,
    `${baseUrl}/api/transcript/${encoded}`,
    `${baseUrl}/api/transcripts/${encoded}`,
    `${baseUrl}/transcript?callId=${encoded}`,
    `${baseUrl}/transcripts/${encoded}`,
  ]
}

function normalizePhone(value: unknown) {
  return String(value || '').replace(/\D/g, '')
}

function phonesMatch(a: string, b: string) {
  const na = normalizePhone(a)
  const nb = normalizePhone(b)
  if (!na || !nb) return false
  if (na === nb) return true
  return na.length >= 10 && nb.length >= 10 && na.slice(-10) === nb.slice(-10)
}

function extractTranscript(payload: any): { transcript: string; status?: string } {
  if (!payload) {
    return { transcript: '' }
  }

  if (typeof payload === 'string') {
    return { transcript: payload }
  }

  const rootTranscript =
    payload.transcript ||
    payload.text ||
    payload.content ||
    payload.message ||
    payload?.data?.transcript ||
    payload?.data?.text ||
    payload?.result?.transcript ||
    payload?.result?.text ||
    ''

  if (typeof rootTranscript === 'string' && rootTranscript.trim()) {
    return {
      transcript: rootTranscript,
      status: payload.status || payload.state || payload?.data?.status || payload?.result?.status,
    }
  }

  if (Array.isArray(payload.messages)) {
    const transcript = payload.messages
      .map((item: any) => (typeof item === 'string' ? item : item?.text || item?.content || ''))
      .filter(Boolean)
      .join('\n')

    return {
      transcript,
      status: payload.status || payload.state,
    }
  }

  if (Array.isArray(payload.transcript)) {
    const transcript = payload.transcript
      .map((item: any) => (typeof item === 'string' ? item : item?.text || item?.content || ''))
      .filter(Boolean)
      .join('\n')

    return {
      transcript,
      status: payload.status || payload.state,
    }
  }

  return {
    transcript: '',
    status: payload.status || payload.state,
  }
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()
    const resolved = await resolveCustomerAccess(authResult)
    if (resolved.error) {
      return resolved.error
    }

    const user = await User.findById(resolved.userId).select('neoCallPhoneNumber').lean()
    const businessNumber = normalizePhone((user as any)?.neoCallPhoneNumber || '')

    if (!businessNumber) {
      return NextResponse.json({ error: 'Business phone number is not configured for this account' }, { status: 400 })
    }

    const callId = request.nextUrl.searchParams.get('callId')
    if (!callId) {
      return NextResponse.json({ error: 'callId is required' }, { status: 400 })
    }

    const db = mongoose.connection.db
    if (db) {
      const callDoc = await db
        .collection('callhistories')
        .findOne({ callId }, { projection: { neocall_number: 1 } })

      if (callDoc?.neocall_number && !phonesMatch(String(callDoc.neocall_number), businessNumber)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const baseUrl = process.env.NEXT_PUBLIC_AI_URL
    const apiKey = process.env.NEXT_PUBLIC_AI_KEY

    if (!baseUrl || !apiKey) {
      return NextResponse.json({ error: 'Calling server is not configured' }, { status: 500 })
    }

    const cleanedBaseUrl = baseUrl.replace(/\/$/, '')
    const endpoints = buildEndpoints(cleanedBaseUrl, callId)

    let lastError = ''
    for (const url of endpoints) {
      try {
        const scopedUrl = new URL(url)
        scopedUrl.searchParams.set('businessNumber', businessNumber)
        scopedUrl.searchParams.set('neocall_number', businessNumber)

        const response = await fetch(scopedUrl.toString(), {
          method: 'GET',
          headers: {
            'x-api-key': apiKey,
            Authorization: `Bearer ${apiKey}`,
            Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
          },
          cache: 'no-store',
        })

        if (!response.ok) {
          lastError = `Transcript endpoint failed (${response.status}) at ${scopedUrl.toString()}`
          continue
        }

        const contentType = response.headers.get('content-type') || ''
        const payload = contentType.includes('application/json') ? await response.json() : await response.text()

        const extracted = extractTranscript(payload)
        return NextResponse.json({
          callId,
          transcript: extracted.transcript || '',
          status: extracted.status || 'unknown',
          source: scopedUrl.toString(),
        })
      } catch (endpointError: any) {
        lastError = endpointError?.message || 'Failed to reach transcript endpoint'
      }
    }

    return NextResponse.json(
      { error: lastError || 'No transcript endpoint returned data' },
      { status: 502 }
    )
  } catch (error) {
    console.error('Error fetching live transcript:', error)
    return NextResponse.json({ error: 'Failed to fetch live transcript' }, { status: 500 })
  }
}
