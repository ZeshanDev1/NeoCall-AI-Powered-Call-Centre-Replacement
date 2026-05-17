import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import mongoose from 'mongoose'
import OutboundCampaign from '@/lib/models/OutboundCampaign'
import OutboundCampaignHistory from '@/lib/models/OutboundCampaignHistory'
import { requireAuth, type AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'
import { generateOutboundStorageKey, uploadFile } from '@/lib/cloudinary-storage'

export const runtime = 'nodejs'

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

function parseCsvLine(line: string): string[] {
  const values: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    const next = line[i + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (char === ',' && !inQuotes) {
      values.push(current.trim())
      current = ''
      continue
    }

    current += char
  }

  values.push(current.trim())
  return values
}

function normalizeHeader(header: string) {
  return String(header || '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .trim()
}

function pickColumn(row: Record<string, string>, keys: string[]) {
  for (const key of keys) {
    const value = row[key]
    if (value && String(value).trim()) {
      return String(value).trim()
    }
  }
  return ''
}

function cleanCsvValue(value: string) {
  const trimmed = String(value || '').trim()
  // Excel often exports text-formatted numbers with a leading apostrophe.
  return trimmed.startsWith("'") ? trimmed.slice(1).trim() : trimmed
}

function normalizePhone(value: unknown) {
  return String(value || '').replace(/\D/g, '')
}

function extractContactPhone(contact: any) {
  return (
    contact?.phone ||
    contact?.phone_number ||
    contact?.contact_number ||
    contact?.contactPhone ||
    contact?.phoneNumber ||
    ''
  )
}

function extractFailureReason(contact: any) {
  return (
    contact?.failure_reason ||
    contact?.failureReason ||
    contact?.error ||
    contact?.errorMessage ||
    contact?.failure_message ||
    ''
  )
}

function normalizeLegacyStatus(value: unknown) {
  const candidate = String(value || '').trim().toLowerCase()
  if (candidate === 'completed' || candidate === 'failed' || candidate === 'rescheduled') {
    return candidate
  }
  return 'scheduled'
}

function normalizeCampaignState(value: unknown) {
  const candidate = String(value || '').trim().toLowerCase()
  if (candidate === 'running') return 'start'
  if (candidate === 'stopped') return 'stop'
  if (candidate === 'completed') return 'complete'
  if (candidate === 'stop' || candidate === 'start' || candidate === 'complete' || candidate === 'idle') return candidate
  return 'stop'
}

function normalizeLegacyContact(contact: any) {
  const firstName = String(contact?.first_name || contact?.firstname || contact?.given_name || '').trim()
  const lastName = String(contact?.last_name || contact?.lastname || contact?.surname || '').trim()
  const explicitName = String(contact?.name || contact?.full_name || contact?.customer_name || '').trim()
  const name = explicitName || `${firstName} ${lastName}`.trim() || String(contact?.phone || contact?.phone_number || '').trim()

  return {
    name,
    phone: String(
      contact?.phone || contact?.phone_number || contact?.contact_number || contact?.contactPhone || contact?.phoneNumber || ''
    ).trim(),
    email: String(contact?.email || contact?.email_address || '').trim(),
    reason: String(contact?.call_purpose || contact?.reason_of_call || contact?.reason || contact?.caller_intent || '').trim(),
    scheduledTime: String(
      contact?.scheduled_time || contact?.scheduledTime || contact?.scheduled_at || contact?.time_of_call || contact?.time || ''
    ).trim(),
    status: normalizeLegacyStatus(contact?.status || contact?.call_status),
    failureReason: String(extractFailureReason(contact) || '').trim(),
    errorMessage: String(extractFailureReason(contact) || '').trim(),
  }
}

async function loadLegacyCampaignDocuments(userId: string) {
  const db = mongoose.connection.db
  if (!db) return []

  return db
    .collection('outboundcampaigns')
    .find({ userId: { $in: [userId, new mongoose.Types.ObjectId(userId)] } })
    .sort({ started_at: -1, updatedAt: -1, _id: -1 })
    .limit(20)
    .toArray()
}

function parseCsv(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length < 2) {
    return []
  }

  const headers = parseCsvLine(lines[0]).map(normalizeHeader)
  const rows = lines.slice(1).map((line) => parseCsvLine(line))

  return rows
    .map((columns) => {
      const row: Record<string, string> = {}
      headers.forEach((header, index) => {
        row[header] = String(columns[index] || '').trim()
      })

      const firstName = pickColumn(row, ['first_name', 'firstname', 'given_name'])
      const lastName = pickColumn(row, ['last_name', 'lastname', 'surname', 'family_name'])
      const explicitName = pickColumn(row, ['name', 'full_name', 'customer_name'])
      const name = cleanCsvValue(explicitName || `${firstName} ${lastName}`.trim())
      const phone = cleanCsvValue(
        pickColumn(row, ['phone', 'phone_number', 'phone_nu', 'mobile', 'contact_number'])
      )
      const email = pickColumn(row, ['email', 'email_address'])
      const reason = pickColumn(row, ['call_purpose', 'reason_of_call', 'reason', 'caller_intent'])
      const scheduledTime = pickColumn(
        row,
        ['scheduled', 'scheduled_date', 'scheduled_time', 'scheduled_at', 'time_of_call', 'time']
      )

      if (!name || !phone) {
        return null
      }

      return {
        name,
        phone,
        email,
        reason,
        scheduledTime,
        status: 'scheduled' as const,
      }
    })
    .filter((row): row is { name: string; phone: string; email: string; reason: string; scheduledTime: string; status: 'scheduled' } => !!row)
}

function summarize(campaign: any, legacyCampaign?: any) {
  const legacyContacts = Array.isArray(legacyCampaign?.contacts) ? legacyCampaign.contacts : []
  const leads = legacyContacts.length > 0 ? legacyContacts.map(normalizeLegacyContact) : Array.isArray(campaign?.leads) ? campaign.leads : []
  const completed = leads.filter((lead: any) => lead.status === 'completed').length
  const failed = leads.filter((lead: any) => lead.status === 'failed').length
  const scheduled = leads.filter((lead: any) => lead.status === 'scheduled').length
  const rescheduled = leads.filter((lead: any) => lead.status === 'rescheduled').length

  return {
    id: String(campaign._id),
    name: campaign.filename || '',
    filename: campaign.filename || '',
    originalName: campaign.filename || '',
    mimeType: campaign.mimeType || 'text/csv',
    size: Number(campaign.size || 0),
    fileStatus: campaign.fileStatus || 'ready',
    errorMessage: '',
    sourceFileName: campaign.filename || '',
    storageUrl: campaign.storageUrl || '',
    sourceStatus: String(legacyCampaign?.status || campaign.campaignStatus || 'idle').trim().toLowerCase(),
    status: normalizeCampaignState(legacyCampaign?.status || campaign.campaignStatus || 'idle'),
    campaignStatus: normalizeCampaignState(legacyCampaign?.status || campaign.campaignStatus || 'idle'),
    startedAt: legacyCampaign?.started_at || null,
    stoppedAt: legacyCampaign?.ended_at || null,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
    totals: {
      total: legacyCampaign?.total_contacts ?? leads.length,
      completed,
      failed,
      scheduled,
      rescheduled,
      progress: leads.length > 0 ? Math.round((completed / leads.length) * 100) : 0,
    },
    leads,
  }
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) return resolved.error

    const subscriptionError = requireActiveSubscription(resolved.hasActiveSubscription)
    if (subscriptionError) return subscriptionError

    const campaigns = await OutboundCampaign.find({ userId: resolved.userId }).sort({ createdAt: -1 }).limit(20).lean()
    const histories = await OutboundCampaignHistory.find({ userId: resolved.userId })
      .sort({ deletedAt: -1 })
      .limit(20)
      .lean()

    const legacyCampaignDocuments = await loadLegacyCampaignDocuments(resolved.userId.toString())

    const campaignsWithFailures = campaigns.map((campaign) => {
      const campaignId = String(campaign._id)
      const legacyCampaign = legacyCampaignDocuments.find((document: any) => {
        const candidateIds = [document?.campaignFileId, document?.campaign_id, document?.campaignId, document?._id]
          .map((value) => String(value || '').trim())
          .filter(Boolean)
        return candidateIds.includes(campaignId) || candidateIds.includes(String(campaign.externalCampaignId || '').trim())
      })

      return summarize(campaign, legacyCampaign)
    })

    return NextResponse.json({
      campaigns: campaignsWithFailures,
      histories: histories.map((history: any) => ({
        id: String(history._id),
        campaignId: String(history.campaignId || ''),
        filename: history.filename || '',
        storageUrl: history.storageUrl || '',
        status: history.status || 'deleted',
        totals: history.totals || {
          total: 0,
          completed: 0,
          failed: 0,
          scheduled: 0,
          rescheduled: 0,
          progress: 0,
        },
        deletedAt: history.deletedAt,
      })),
    })
  } catch (error) {
    console.error('Error listing outbound campaigns:', error)
    return NextResponse.json({ error: 'Failed to fetch outbound campaigns' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) return resolved.error

    const subscriptionError = requireActiveSubscription(resolved.hasActiveSubscription)
    if (subscriptionError) return subscriptionError

    const formData = await request.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'CSV file is required' }, { status: 400 })
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      return NextResponse.json({ error: 'Only .csv files are supported' }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: 'CSV too large. Maximum size is 5MB' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)
    const text = fileBuffer.toString('utf-8')
    const leads = parseCsv(text)

    if (leads.length === 0) {
      return NextResponse.json(
        {
          error:
            'No valid rows found. Required columns include phone with either name or first/last name.',
        },
        { status: 400 }
      )
    }

    const customerUserId = resolved.userId.toString()
    const storageKey = generateOutboundStorageKey(customerUserId, file.name)
    const storageResult = await uploadFile(storageKey, fileBuffer, file.type || 'text/csv')

    const campaign = await OutboundCampaign.create({
      userId: resolved.userId,
      filename: file.name,
      mimeType: file.type || 'text/csv',
      size: file.size,
      fileStatus: 'ready',
      storageProvider: storageResult.provider,
      storageKey: storageResult.key,
      storageUrl: storageResult.url,
      campaignStatus: 'idle',
      leads,
    })

    return NextResponse.json({ campaign: summarize(campaign.toObject()) }, { status: 201 })
  } catch (error) {
    console.error('Error creating outbound campaign:', error)
    const message = error instanceof Error ? error.message : 'Failed to create outbound campaign'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
