declare const cy: any

// Mock the dashboard API so frontend tests do not call the real backend.
// Usage in a spec:
//   import { mockDashboardApi } from './mocks/dashboard.mock'
//   mockDashboardApi()
//   cy.visit('/dashboard')
//   cy.wait('@getDashboard')
export const mockDashboardApi = (overrides: Partial<{
  user: { name: string; email: string; company: string }
  plan: { planName: string; callsPerMonth: number }
  stats: { totalCalls: number; completedCalls: number; missedCalls: number; failedCalls: number }
  recentCalls: Array<{ id: string; duration: string; status: string; date: string; phoneNumber: string }>
}> = {}) => {
  const basePayload = {
    user: {
      name: 'Ava Daniels',
      email: 'ava.daniels@example.com',
      company: 'Orbit Labs',
    },
    plan: {
      planName: 'Growth',
      callsPerMonth: 2500,
    },
    stats: {
      totalCalls: 1480,
      completedCalls: 1310,
      missedCalls: 90,
      failedCalls: 80,
    },
    recentCalls: [
      { id: 'CALL-41025', duration: '180s', status: 'completed', date: '2024-09-20', phoneNumber: '+1-415-555-0112' },
      { id: 'CALL-41024', duration: '242s', status: 'missed', date: '2024-09-19', phoneNumber: '+1-917-555-0147' },
      { id: 'CALL-41023', duration: '95s', status: 'failed', date: '2024-09-19', phoneNumber: '+1-206-555-0199' },
      { id: 'CALL-41022', duration: '305s', status: 'completed', date: '2024-09-18', phoneNumber: '+44-20-7946-0958' },
      { id: 'CALL-41021', duration: '122s', status: 'completed', date: '2024-09-17', phoneNumber: '+61-2-9374-2111' },
    ],
  }

  // Override only the pieces you need per test (e.g., stats.failedCalls = 5 to test success states).
  const payload = {
    ...basePayload,
    ...overrides,
    stats: { ...basePayload.stats, ...(overrides.stats || {}) },
    user: { ...basePayload.user, ...(overrides.user || {}) },
    plan: { ...basePayload.plan, ...(overrides.plan || {}) },
    recentCalls: overrides.recentCalls ?? basePayload.recentCalls,
  }

  cy.intercept('GET', '/api/dashboard*', (req: any) => {
    // For error cases, change statusCode or swap body to { error: 'message' }.
    req.reply({ statusCode: 200, body: payload })
  }).as('getDashboard')
}
