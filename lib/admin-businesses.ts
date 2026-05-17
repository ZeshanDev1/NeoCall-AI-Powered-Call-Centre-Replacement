export type BusinessPlanGroup = 'free' | 'paid' | 'enterprise'
export type BusinessStatus = 'active' | 'suspended' | 'pending'

export function normalizePhone(value: string) {
  return (value || '').replace(/\D/g, '')
}

export function parseEventDate(value: unknown) {
  if (!value) return null
  const date = new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

export function dayKey(date: Date) {
  return date.toISOString().split('T')[0]
}

export function monthKey(date: Date) {
  return date.toISOString().slice(0, 7)
}

export function monthLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function businessStatusFromUser(user: { approvalStatus?: string; accountStatus?: string }): BusinessStatus {
  if (user.accountStatus === 'restricted') {
    return 'suspended'
  }

  if (user.approvalStatus === 'approved') {
    return 'active'
  }

  return 'pending'
}

export function planGroupFromPlan(planName?: string | null): BusinessPlanGroup {
  if (!planName) {
    return 'free'
  }

  if (planName === 'Enterprise') {
    return 'enterprise'
  }

  if (planName === 'Basic' || planName === 'Pro') {
    return 'paid'
  }

  return 'free'
}

export function isLiveCallStatus(status: string) {
  return ['ringing', 'connected', 'in-progress', 'in progress', 'live', 'ongoing', 'queued'].includes(
    String(status || '').toLowerCase().trim()
  )
}

export function formatDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.round(Number(seconds) || 0))
  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = totalSeconds % 60
  if (!minutes) {
    return `${remainingSeconds}s`
  }
  return `${minutes}m ${remainingSeconds.toString().padStart(2, '0')}s`
}
