export interface Latency {
  min: number
  max: number
}

export interface CORS {
  enabled: boolean
  origins: string[]
}

export interface Server {
  port: number
  prefix: string
  cors: CORS
  latency: Latency
}

export interface AuthToken {
  value: string
  label: string
}

export interface Auth {
  enabled: boolean
  header: string
  scheme: string
  tokens: AuthToken[]
}

export interface Match {
  auth?: string
  query?: Record<string, string>
  headers?: Record<string, string>
  body?: Record<string, string>
}

export interface Response {
  status: number
  headers?: Record<string, string>
  body?: unknown
  latency?: Latency
}

export interface Case {
  id: string
  name: string
  priority: number
  match: Match
  response: Response
}

export interface Endpoint {
  id: string
  path: string
  method: string
  description: string
  cases: Case[]
}

export interface Config {
  version: string
  server: Server
  auth: Auth
  endpoints: Endpoint[]
}

export interface LogEntry {
  id: string
  timestamp: string
  method: string
  path: string
  status: number
  matchedCase: string
  latency: number
  queryParams: Record<string, string>
  reqHeaders: Record<string, string>
}

export interface ServerStatus {
  running: boolean
  port: number
  pendingChanges: boolean
  error?: string
}

async function responseError(res: globalThis.Response): Promise<Error> {
  const text = (await res.text().catch(() => '')).trim()
  try {
    const body: unknown = JSON.parse(text)
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' && body.error.trim()) return new Error(body.error)
  } catch { /* Proxies and unavailable servers may return plain text instead of JSON. */ }
  return new Error(`HTTP ${res.status}: ${text || res.statusText || 'Request failed. Please try again.'}`)
}

async function fetchJSON<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, opts)
  if (!res.ok) throw await responseError(res)
  return res.json()
}

export async function getConfig(): Promise<Config> {
  return fetchJSON<Config>('/api/config')
}

export async function updateServer(data: Server): Promise<Server> {
  return fetchJSON<Server>('/api/config/server', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function updateAuth(data: Auth): Promise<Auth> {
  return fetchJSON<Auth>('/api/config/auth', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function listEndpoints(): Promise<Endpoint[]> {
  return fetchJSON<Endpoint[]>('/api/endpoints')
}

export async function createEndpoint(data: Endpoint): Promise<Endpoint> {
  return fetchJSON<Endpoint>('/api/endpoints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function updateEndpoint(id: string, data: Endpoint): Promise<Endpoint> {
  return fetchJSON<Endpoint>(`/api/endpoints/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function deleteEndpoint(id: string): Promise<void> {
  const res = await fetch(`/api/endpoints/${id}`, { method: 'DELETE' })
  if (!res.ok) throw await responseError(res)
}

export async function startServer(): Promise<{ ok: boolean }> {
  return fetchJSON<{ ok: boolean }>('/api/server/start', { method: 'POST' })
}

export async function stopServer(): Promise<{ ok: boolean }> {
  return fetchJSON<{ ok: boolean }>('/api/server/stop', { method: 'POST' })
}

export async function getStatus(): Promise<ServerStatus> {
  return fetchJSON<ServerStatus>('/api/server/status')
}

export async function exportYAML(): Promise<string> {
  const res = await fetch('/api/config/export')
  if (!res.ok) throw await responseError(res)
  return res.text()
}

export async function importYAML(yamlText: string): Promise<Config> {
  const res = await fetch('/api/config/import', {
    method: 'POST',
    headers: { 'Content-Type': 'text/yaml' },
    body: yamlText,
  })
  if (!res.ok) throw await responseError(res)
  return res.json()
}

export async function getLogs(): Promise<LogEntry[]> {
  return fetchJSON<LogEntry[]>('/api/logs')
}

export async function clearLogs(): Promise<void> {
  const res = await fetch('/api/logs', { method: 'DELETE' })
  if (!res.ok) throw await responseError(res)
}
