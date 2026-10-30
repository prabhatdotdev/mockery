import type { Endpoint } from './api'

export function createBlankEndpoint(): Endpoint {
  return {
    id: crypto.randomUUID(), method: 'GET', path: '/new-endpoint', description: '',
    cases: [{ id: crypto.randomUUID(), name: 'Success', priority: 1, match: {}, response: { status: 200, headers: {}, body: {} } }],
  }
}

export function createExampleEndpoints(): Endpoint[] {
  return [
    {
      id: crypto.randomUUID(), method: 'GET', path: '/tasks', description: 'List tasks — example project',
      cases: [{
        id: crypto.randomUUID(), name: 'Task list', priority: 1, match: {},
        response: { status: 200, body: { tasks: [{ id: 1, title: 'Try your first mock request', completed: false }] } },
      }],
    },
    {
      id: crypto.randomUUID(), method: 'POST', path: '/tasks', description: 'Create a task — static example response',
      cases: [{
        id: crypto.randomUUID(), name: 'Task created', priority: 1, match: {},
        response: { status: 201, body: { id: 2, title: 'New task', completed: false } },
      }],
    },
  ]
}
