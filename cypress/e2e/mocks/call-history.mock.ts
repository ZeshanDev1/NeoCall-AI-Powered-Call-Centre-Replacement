declare const cy: any

// Mock the call history API for both GET and POST operations.
// Usage in a spec:
//   import { mockCallHistoryApi } from './mocks/call-history.mock'
//   mockCallHistoryApi()
//   cy.visit('/call-history')
//   cy.wait(['@getCallHistory', '@createCallHistory']) // wait for whichever you trigger
export const mockCallHistoryApi = (overrides: Partial<{
  list: Array<{ id: string; duration: string; status: string; date: string; phoneNumber: string }>
  getStatus: number
  postStatus: number
}> = {}) => {
  const baseList = [
    { id: 'CALL-51011', duration: '210s', status: 'completed', date: '2024-09-20', phoneNumber: '+1-312-555-0112' },
    { id: 'CALL-51010', duration: '55s', status: 'missed', date: '2024-09-20', phoneNumber: '+1-213-555-0181' },
    { id: 'CALL-51009', duration: '134s', status: 'completed', date: '2024-09-19', phoneNumber: '+1-646-555-0193' },
    { id: 'CALL-51008', duration: '402s', status: 'completed', date: '2024-09-18', phoneNumber: '+49-30-9876-1122' },
    { id: 'CALL-51007', duration: '88s', status: 'failed', date: '2024-09-17', phoneNumber: '+33-1-42-68-53-00' },
  ]

  const list = overrides.list ?? baseList
  const getStatus = overrides.getStatus ?? 200
  const postStatus = overrides.postStatus ?? 201

  cy.intercept('GET', '/api/call-history*', (req: any) => {
    // To test empty state, set overrides.list = [] when calling mockCallHistoryApi.
    // To simulate an error, set overrides.getStatus = 500 and maybe reply with { error: 'Failed to fetch call history' }.
    req.reply({ statusCode: getStatus, body: getStatus === 200 ? list : { error: 'Failed to fetch call history' } })
  }).as('getCallHistory')

  cy.intercept('POST', '/api/call-history', (req: any) => {
    const incoming = req.body || {}
    const created = {
      id: incoming.callId || 'MOCK-CALL-NEW',
      duration: `${incoming.duration || 180}s`,
      status: incoming.status || 'completed',
      date: incoming.date || new Date().toISOString().split('T')[0],
      phoneNumber: incoming.phoneNumber || '+1-555-555-0100',
      userId: incoming.userId || 'mock-user',
    }

    // Adjust postStatus to 400/500 to exercise error handling paths.
    req.reply({ statusCode: postStatus, body: postStatus === 201 ? created : { error: 'Failed to create call history' } })
  }).as('createCallHistory')
}
