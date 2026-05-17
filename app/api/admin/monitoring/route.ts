import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type HealthPayload = {
  status?: string
  service?: string
  version?: string
  uptime_s?: number
}

type MetricsPayload = {
  system?: {
    uptime_s?: number
    uptime_human?: string
    db_latency_ms?: number | null
    db_status?: string
  }
  call_stats?: {
    total_calls?: number
    completed_calls?: number
    avg_duration_s?: number
    performance?: {
      avg_llm_api_latency_s?: number | null
      avg_asr_latency_s?: number | null
      avg_tts_latency_s?: number | null
    }
  }
}

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

function asNumber(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function scoreFromLatency(latencyMs: number | null, goodMs: number, warnMs: number) {
  if (latencyMs === null) return { status: 'unknown', severity: 'warning' as const }
  if (latencyMs <= goodMs) return { status: 'operational', severity: 'ok' as const }
  if (latencyMs <= warnMs) return { status: 'degraded', severity: 'warning' as const }
  return { status: 'critical', severity: 'critical' as const }
}

async function fetchJsonWithTiming(url: string, init: RequestInit) {
  const startedAt = Date.now()
  const response = await fetch(url, { ...init, cache: 'no-store' })
  const latencyMs = Date.now() - startedAt
  const contentType = response.headers.get('content-type') || ''

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    return {
      ok: false,
      status: response.status,
      latencyMs,
      data: null,
      error: bodyText || `HTTP ${response.status}`,
      contentType,
    }
  }

  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  return {
    ok: true,
    status: response.status,
    latencyMs,
    data,
    error: '',
    contentType,
  }
}

function nowIso() {
  return new Date().toISOString()
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const baseUrl = (process.env.AI_URL || process.env.NEXT_PUBLIC_AI_URL || '').replace(/\/$/, '')
    const apiKey = process.env.AI_KEY || process.env.NEXT_PUBLIC_AI_KEY || ''

    if (!baseUrl || !apiKey) {
      return NextResponse.json({ error: 'Calling server is not configured' }, { status: 500 })
    }

    const healthUrl = `${baseUrl}/health`
    const metricCandidates = [`${baseUrl}/api/metrics`, `${baseUrl}/metrics`]

    const healthResp = await fetchJsonWithTiming(healthUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
      },
    })

    let metricsResp: Awaited<ReturnType<typeof fetchJsonWithTiming>> | null = null
    let metricsSource = ''

    for (const endpoint of metricCandidates) {
      const scoped = new URL(endpoint)
      scoped.searchParams.set('x-api-key', apiKey)

      const result = await fetchJsonWithTiming(scoped.toString(), {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
        },
      })

      if (result.ok) {
        metricsResp = result
        metricsSource = scoped.toString()
        break
      }

      if (result.status !== 404) {
        metricsResp = result
      }
    }

    const healthData = (healthResp.ok ? (healthResp.data || {}) : {}) as HealthPayload
    const metricsData = (metricsResp?.ok ? (metricsResp.data || {}) : {}) as MetricsPayload

    const system = metricsData.system || {}
    const callStats = metricsData.call_stats || {}
    const perf = callStats.performance || {}

    const dbLatencyMs = asNumber(system.db_latency_ms)
    const asrMs = asNumber(perf.avg_asr_latency_s)
    const llmMs = asNumber(perf.avg_llm_api_latency_s)
    const ttsMs = asNumber(perf.avg_tts_latency_s)

    const asrLatencyMs = asrMs === null ? null : Math.round(asrMs * 1000)
    const llmLatencyMs = llmMs === null ? null : Math.round(llmMs * 1000)
    const ttsLatencyMs = ttsMs === null ? null : Math.round(ttsMs * 1000)

    const completedCallsRaw = asNumber(callStats.completed_calls)
    const totalCallsRaw = asNumber(callStats.total_calls)
    const completedCalls = completedCallsRaw ?? 0
    const totalCalls = totalCallsRaw ?? 0
    const completionRate = totalCalls > 0 ? Math.round((completedCalls / totalCalls) * 10000) / 100 : null

    const apiHealthy = healthResp.ok && String(healthData.status || '').toLowerCase() === 'ok'
    const dbHealth = scoreFromLatency(dbLatencyMs, 120, 350)
    const llmHealth = scoreFromLatency(llmLatencyMs, 700, 1600)

    const components = [
      {
        name: 'API Gateway',
        status: healthResp.ok ? (apiHealthy ? 'operational' : 'critical') : 'unknown',
        uptime: healthResp.ok ? (apiHealthy ? 'healthy' : 'unreachable') : '-',
      },
      {
        name: 'Database Cluster',
        status: String(system.db_status || '-') === 'connected' ? dbHealth.status : metricsResp?.ok ? 'critical' : 'unknown',
        uptime: dbLatencyMs === null ? '-' : `${dbLatencyMs} ms`,
      },
      {
        name: 'AI Engine (LLM)',
        status: metricsResp?.ok ? llmHealth.status : 'unknown',
        uptime: llmLatencyMs === null ? '-' : `${llmLatencyMs} ms`,
      },
      {
        name: 'Call Processing',
        status:
          completionRate === null
            ? 'unknown'
            : completionRate >= 90
            ? 'operational'
            : completionRate >= 75
            ? 'degraded'
            : 'critical',
        uptime: completionRate === null ? '-' : `${completionRate}% completion`,
      },
    ]

    const alerts = [
      healthResp.ok && !apiHealthy
        ? { severity: 'high', title: 'API health endpoint is unreachable', description: 'Calling server /health check failed.' }
        : null,
      metricsResp?.ok && String(system.db_status || '-') !== 'connected'
        ? { severity: 'high', title: 'Database status is not connected', description: `db_status=${String(system.db_status || '-')}` }
        : null,
      dbLatencyMs !== null && dbLatencyMs > 350
        ? { severity: 'medium', title: 'Database latency is elevated', description: `Current ping: ${dbLatencyMs} ms` }
        : null,
      llmLatencyMs !== null && llmLatencyMs > 1600
        ? { severity: 'medium', title: 'LLM latency is elevated', description: `Current average: ${llmLatencyMs} ms` }
        : null,
      completionRate !== null && completionRate < 75
        ? {
            severity: 'medium',
            title: 'Call completion rate dropped',
            description: `Completion rate is ${completionRate}% (${completedCalls}/${totalCalls}).`,
          }
        : null,
      !metricsResp?.ok
        ? {
            severity: 'high',
            title: 'Metrics feed temporarily unavailable',
            description: 'Live metrics endpoint did not return data. Showing fallback values.',
          }
        : null,
    ].filter(Boolean)

    const uptimeSeconds = asNumber(system.uptime_s) ?? asNumber(healthData.uptime_s) ?? 0

    return NextResponse.json({
      fetchedAt: nowIso(),
      source: {
        health: healthUrl,
        metrics: metricsSource,
      },
      degraded: !healthResp.ok || !metricsResp?.ok,
      kpis: {
        apiStatus: healthResp.ok ? (apiHealthy ? 'Operational' : 'Down') : '-',
        uptimeSeconds,
        uptimeHuman: system.uptime_human || null,
        dbLatencyMs,
        totalCalls: totalCallsRaw,
        completedCalls: completedCallsRaw,
        completionRate,
      },
      latencyMetrics: {
        asr_avg: asrLatencyMs,
        llm_avg: llmLatencyMs,
        tts_avg: ttsLatencyMs,
      },
      systemHealth: {
        dbStatus: String(system.db_status || '-'),
        apiStatus: String(healthData.status || '-'),
        components,
        alerts,
      },
    })
  } catch (error) {
    console.error('Error fetching admin monitoring data:', error)
    return NextResponse.json({ error: 'Failed to fetch monitoring data' }, { status: 500 })
  }
}
