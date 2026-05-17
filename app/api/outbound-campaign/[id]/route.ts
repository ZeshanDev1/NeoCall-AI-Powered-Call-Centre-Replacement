import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import mongoose from 'mongoose'
import OutboundCampaign, { type IOutboundLead } from '@/lib/models/OutboundCampaign'
import OutboundCampaignHistory from '@/lib/models/OutboundCampaignHistory'
import { requireAuth, type AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'
import { deleteFile } from '@/lib/cloudinary-storage'

type LeadStatus = 'scheduled' | 'rescheduled' | 'completed' | 'failed'

type CallingServerStartResponse = {
  success?: boolean
  campaign_id?: string
  campaignId?: string
  message?: string
  [key: string]: unknown
}

function buildTotals(leads: IOutboundLead[]) {
  const completed = leads.filter((lead) => String(lead.status) === 'completed').length
  const failed = leads.filter((lead) => String(lead.status) === 'failed').length
  const scheduled = leads.filter((lead) => String(lead.status) === 'scheduled').length
  const rescheduled = leads.filter((lead) => String(lead.status) === 'rescheduled').length
  const total = leads.length
  return {
    total,
    completed,
    failed,
    scheduled,
    rescheduled,
    progress: total > 0 ? Math.round((completed / total) * 100) : 0,
  }
}

const CALLING_SERVER_BASE_URL =
  process.env.CALLING_SERVER_BASE_URL || 'https://prejudicial-carley-amenably.ngrok-free.dev'
const CALLING_SERVER_API_KEY =
  process.env.CALLING_SERVER_API_KEY || 'neocall-super-secret-key-change-in-production-2024'

function getCallingServerUrl(path: string) {
  return `${CALLING_SERVER_BASE_URL.replace(/\/$/, '')}${path}`
}

async function startRemoteCampaign(campaignFileId: string, userId: string) {
  const response = await fetch(getCallingServerUrl('/api/calls/start-call-campaign'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': CALLING_SERVER_API_KEY,
    },
    body: JSON.stringify({ campaignFileId, userId }),
    cache: 'no-store',
  })

  const data = (await response.json().catch(() => ({}))) as CallingServerStartResponse
  if (!response.ok || data?.success === false) {
    const message =
      (typeof data?.message === 'string' && data.message) ||
      `Calling server start failed with status ${response.status}`
    throw new Error(message)
  }

  const remoteCampaignId = String(data?.campaign_id || data?.campaignId || '').trim()
  if (!remoteCampaignId) {
    throw new Error('Calling server did not return a campaign id')
  }

  return { remoteCampaignId }
}

async function stopRemoteCampaign(remoteCampaignId: string) {
  const response = await fetch(getCallingServerUrl('/api/calls/stop-call-campaign'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': CALLING_SERVER_API_KEY,
    },
    body: JSON.stringify({ campaignId: remoteCampaignId }),
    cache: 'no-store',
  })

  const data = (await response.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!response.ok || data?.success === false) {
    const message =
      (typeof data?.message === 'string' && data.message) ||
      `Calling server stop failed with status ${response.status}`
    throw new Error(message)
  }
}

function cleanValue(value: unknown) {
  return String(value ?? '').trim()
}

function normalizeStatus(value: unknown): LeadStatus {
  const candidate = cleanValue(value).toLowerCase()
  if (candidate === 'completed' || candidate === 'failed' || candidate === 'rescheduled') {
    return candidate
  }
  return 'scheduled'
}

function normalizeLeads(rawLeads: unknown): IOutboundLead[] {
  if (!Array.isArray(rawLeads)) {
    return []
  }

  const leads = rawLeads
    .map((item) => {
      const lead = (item || {}) as Record<string, unknown>
      const name = cleanValue(lead.name)
      const phone = cleanValue(lead.phone)

      if (!name || !phone) {
        return null
      }

      const email = cleanValue(lead.email)
      const reason = cleanValue(lead.reason)
      const scheduledTime = cleanValue(lead.scheduledTime)
      const errorMessage = cleanValue(lead.errorMessage)

      return {
        name,
        phone,
        email,
        reason,
        scheduledTime,
        status: normalizeStatus(lead.status),
        errorMessage,
      }
    })
    .filter(
      (
        lead
      ): lead is {
        name: string
        phone: string
        email: string
        reason: string
        scheduledTime: string
        status: LeadStatus
        errorMessage: string
      } => lead !== null
    )

  return leads as IOutboundLead[]
}

function summarize(campaign: any) {
  const leads = Array.isArray(campaign?.leads) ? campaign.leads : []
  const completed = leads.filter((lead: any) => lead.status === 'completed').length
  const failed = leads.filter((lead: any) => lead.status === 'failed').length
  const scheduled = leads.filter((lead: any) => lead.status === 'scheduled').length
  const rescheduled = leads.filter((lead: any) => lead.status === 'rescheduled').length

  return {
    id: String(campaign._id),
    name: campaign.filename || '',
    sourceFileName: campaign.filename || '',
    status: campaign.campaignStatus || 'stop',
    campaignStatus: campaign.campaignStatus || 'stop',
    externalCampaignId: campaign.externalCampaignId || '',
    startedAt: null,
    stoppedAt: null,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
    totals: {
      total: leads.length,
      completed,
      failed,
      scheduled,
      rescheduled,
      progress: leads.length > 0 ? Math.round((completed / leads.length) * 100) : 0,
    },
    leads,
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    const { id } = await params
    const campaign = await OutboundCampaign.findOne({ _id: id, userId: resolved.userId })

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const payload = await request.json().catch(() => ({}))
    const action = String(payload?.action || '').toLowerCase()

    if (!['start', 'stop', 'complete', 'update_leads'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Use start, stop, complete, or update_leads.' },
        { status: 400 }
      )
    }

    if (action === 'update_leads') {
      const leads = normalizeLeads(payload?.leads)

      if (leads.length === 0) {
        return NextResponse.json(
          { error: 'At least one valid lead is required. Each lead must include name and phone.' },
          { status: 400 }
        )
      }

      campaign.leads = leads
      await campaign.save()
      return NextResponse.json({ campaign: summarize(campaign.toObject()) })
    }

    if (action === 'start') {
      const remote = await startRemoteCampaign(String(campaign._id), resolved.userId.toString())
      campaign.externalCampaignId = remote.remoteCampaignId
      campaign.campaignStatus = 'start'
      await campaign.save()
    } else if (action === 'stop') {
      if (!campaign.externalCampaignId) {
        return NextResponse.json(
          {
            error: 'No running remote campaign found for this file. Start the campaign first.',
          },
          { status: 400 }
        )
      }

      await stopRemoteCampaign(campaign.externalCampaignId)
      campaign.campaignStatus = 'stop'
      await campaign.save()
    } else {
      campaign.campaignStatus = 'complete'
      await campaign.save()
    }

    return NextResponse.json({ campaign: summarize(campaign.toObject()) })
  } catch (error) {
    console.error('Error updating outbound campaign:', error)
    return NextResponse.json({ error: 'Failed to update outbound campaign' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    const { id } = await params
    const campaign = await OutboundCampaign.findOne({ _id: id, userId: resolved.userId })

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const fileKey = campaign.storageKey
    if (fileKey) {
      try {
        await deleteFile(fileKey, campaign.storageProvider)
      } catch (cloudinaryError) {
        console.error('Failed to delete outbound campaign file from Cloudinary:', cloudinaryError)
        return NextResponse.json(
          {
            error: 'Failed to delete file from Cloudinary. Campaign record was preserved.',
          },
          { status: 502 }
        )
      }
    }

    const totals = buildTotals(Array.isArray(campaign.leads) ? campaign.leads : [])

    try {
      await OutboundCampaignHistory.create({
        userId: resolved.userId,
        campaignId: campaign._id,
        filename: campaign.filename || '',
        storageUrl: campaign.storageUrl || '',
        status: 'deleted',
        totals,
        deletedAt: new Date(),
      })
    } catch (historyError) {
      console.error('Failed to write outbound campaign history:', historyError)
    }


    // Also delete the related document from the legacy/outboundcampaigns collection if it exists
    try {
      const mongooseModule = (await import('mongoose')).default
      const db = mongooseModule.connection.db
      if (db && campaign.externalCampaignId) {
        const outboundCampaignsCollection = db.collection('outboundcampaigns') as any
        const legacyObjectId = mongooseModule.Types.ObjectId.isValid(campaign.externalCampaignId)
          ? new mongooseModule.Types.ObjectId(campaign.externalCampaignId)
          : null

        await outboundCampaignsCollection.deleteOne({
          $or: [
            ...(legacyObjectId ? [{ _id: legacyObjectId }] : []),
            { campaign_id: campaign.externalCampaignId },
            { campaignId: campaign.externalCampaignId },
          ],
        } as any)
      }
    } catch (legacyDeleteError) {
      console.error('Failed to delete related outboundcampaigns document:', legacyDeleteError);
    }

    await campaign.deleteOne()

    return NextResponse.json({ success: true, cloudinarySynced: true })
  } catch (error) {
    console.error('Error deleting outbound campaign:', error)
    return NextResponse.json({ error: 'Failed to delete outbound campaign' }, { status: 500 })
  }
}
