// Mock the billing API for plan and invoices.
// Usage in a spec:
//   import { mockBillingApi } from './mocks/billing.mock'
//   mockBillingApi()
//   cy.visit('/billing')
//   cy.wait('@getBilling')
export const mockBillingApi = (overrides: Partial<{
  plan: {
    planName: string
    price: number
    callsPerMonth: number
    features: string[]
    renewalDate: string
  }
  invoices: Array<{ id: string; date: string; amount: string; status: string }>
  getStatus: number
  postStatus: number
}> = {}) => {
  const basePayload = {
    plan: {
      planName: 'Scale',
      price: 499,
      callsPerMonth: 5000,
      features: [
        '5,000 calls/month',
        'Advanced AI customization',
        'Priority chat + email support',
        'SSO + audit logs',
      ],
      renewalDate: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString(),
    },
    invoices: [
      { id: 'INV-2024-0901', date: '2024-09-01', amount: '$499.00', status: 'paid' },
      { id: 'INV-2024-0801', date: '2024-08-01', amount: '$499.00', status: 'paid' },
      { id: 'INV-2024-0701', date: '2024-07-01', amount: '$449.00', status: 'paid' },
    ],
  }

  const payload = {
    ...basePayload,
    ...overrides,
    plan: { ...basePayload.plan, ...(overrides.plan || {}) },
    invoices: overrides.invoices ?? basePayload.invoices,
  }

  const getStatus = overrides.getStatus ?? 200
  const postStatus = overrides.postStatus ?? 200

  cy.intercept('GET', '/api/billing*', (req) => {
    // To simulate missing invoices, set overrides.invoices = [] when calling mockBillingApi.
    // To throw an error, set overrides.getStatus = 500 to return an error payload instead.
    const body = getStatus === 200 ? payload : { error: 'Failed to fetch billing data' }
    req.reply({ statusCode: getStatus, body })
  }).as('getBilling')

  cy.intercept('POST', '/api/billing', (req) => {
    const incoming = req.body || {}
    const updatedPlan = {
      planName: incoming.planName || payload.plan.planName,
      price: incoming.price || payload.plan.price,
      callsPerMonth: incoming.callsPerMonth || payload.plan.callsPerMonth,
      renewalDate: incoming.renewalDate || payload.plan.renewalDate,
      features: payload.plan.features,
    }

    // Use postStatus = 400/500 to cover failure flows in the UI.
    req.reply({ statusCode: postStatus, body: postStatus === 200 ? updatedPlan : { error: 'Failed to update billing data' } })
  }).as('updateBilling')
}
