import type { Endpoint, Server } from './api'

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`

export function buildCurlRequest(endpoint: Endpoint, server: Server): string {
  const method = endpoint.method === 'HEAD' ? '--head' : `--request ${quote(endpoint.method)}`
  const url = `http://localhost:${server.port}${server.prefix}${endpoint.path}`
  const body = ['POST', 'PUT', 'PATCH'].includes(endpoint.method) ? " --header 'Content-Type: application/json' --data '{}'" : ''
  return `curl -i --globoff ${method} ${quote(url)}${body}`
}
