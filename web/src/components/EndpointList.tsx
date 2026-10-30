import { CirclePlus } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Endpoint } from '../lib/api'

const EMPTY: Endpoint[] = []
export default function EndpointList() {
  const endpoints = useStore((s) => s.config?.endpoints ?? EMPTY)
  const selectedId = useStore((s) => s.selectedEndpointId)
  const view = useStore((s) => s.view)
  const add = useStore((s) => s.addEndpoint)
  const select = useStore((s) => s.selectEndpoint)
  return (
    <section className="endpoint-sidebar" aria-label="Endpoints">
      <h2 className="sidebar-section-heading">Endpoints</h2>
      <button className="sidebar-add" onClick={() => add({
        id: crypto.randomUUID(), method: 'GET', path: '/new-endpoint', description: '',
        cases: [{ id: crypto.randomUUID(), name: 'Success', priority: 1, match: {}, response: { status: 200, headers: {}, body: {} } }],
      })}><CirclePlus size={19} />Add endpoint</button>
      {endpoints.length === 0 && <p className="sidebar-empty">No endpoints configured.</p>}
      {endpoints.map((ep) => (
        <button key={ep.id} className={`endpoint-item${view === 'endpoints' && selectedId === ep.id ? ' active' : ''}`} onClick={() => select(ep.id)} aria-current={view === 'endpoints' && selectedId === ep.id ? 'true' : undefined} title={`${ep.method} ${ep.path}`}>
          <span className={`method-badge method-${ep.method.toLowerCase()}`}>{ep.method}</span><span className="mono">{ep.path}</span>
        </button>
      ))}
    </section>
  )
}
