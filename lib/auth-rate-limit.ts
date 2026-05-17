type AttemptState = {
  attempts: number
  lockUntil: number
  firstAttemptAt: number
}

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 8
const LOCK_MS = 15 * 60 * 1000

const loginAttempts = new Map<string, AttemptState>()

function cleanup(now: number): void {
  for (const [key, state] of loginAttempts.entries()) {
    const stale = now - state.firstAttemptAt > WINDOW_MS && state.lockUntil <= now
    if (stale) {
      loginAttempts.delete(key)
    }
  }
}

export function getRateLimitKey(email: string, ip: string): string {
  return `${email.toLowerCase().trim()}::${ip}`
}

export function isLoginBlocked(key: string): { blocked: boolean; retryAfterSeconds?: number } {
  const now = Date.now()
  cleanup(now)

  const state = loginAttempts.get(key)
  if (!state) {
    return { blocked: false }
  }

  if (state.lockUntil > now) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((state.lockUntil - now) / 1000)),
    }
  }

  return { blocked: false }
}

export function recordLoginFailure(key: string): void {
  const now = Date.now()
  const existing = loginAttempts.get(key)

  if (!existing || now - existing.firstAttemptAt > WINDOW_MS) {
    loginAttempts.set(key, {
      attempts: 1,
      lockUntil: 0,
      firstAttemptAt: now,
    })
    return
  }

  const attempts = existing.attempts + 1
  const lockUntil = attempts >= MAX_ATTEMPTS ? now + LOCK_MS : 0

  loginAttempts.set(key, {
    attempts,
    lockUntil,
    firstAttemptAt: existing.firstAttemptAt,
  })
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key)
}
