import { useState } from 'react'
import { GripVertical, Plus, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Case, Endpoint } from '../lib/api'
import CaseEditor from './CaseEditor'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

function EndpointDetails({ endpoint }: { endpoint: Endpoint }) {
  const edit = useStore((s) => s.editEndpoint)
  const remove = useStore((s) => s.removeEndpoint)
  const [selectedCaseId, setSelectedCaseId] = useState(endpoint.cases[0]?.id ?? null)
  const selectedCase = endpoint.cases.find((c) => c.id === selectedCaseId) ?? endpoint.cases[0]
  const cases = endpoint.cases.toSorted((a, b) => a.priority - b.priority)
  const update = (next: Endpoint) => edit(endpoint.id, next)
  const updateCase = (next: Case) => update({ ...endpoint, cases: endpoint.cases.map((c) => c.id === next.id ? next : c) })
  const addCase = () => {
    const next: Case = {
      id: crypto.randomUUID(), name: 'New case', priority: Math.max(0, ...endpoint.cases.map((c) => c.priority)) + 1,
      match: {}, response: { status: 200, headers: {}, body: {} },
    }
    update({ ...endpoint, cases: [...endpoint.cases, next] })
    setSelectedCaseId(next.id)
  }

  return (
    <>
      <div className="endpoint-form" aria-label="Endpoint configuration">
        <select aria-label="HTTP method" value={endpoint.method} onChange={(e) => update({ ...endpoint, method: e.target.value })}>
          {METHODS.map((method) => <option key={method}>{method}</option>)}
        </select>
        <input className="mono" aria-label="Endpoint path" value={endpoint.path} placeholder="/users" onChange={(e) => update({ ...endpoint, path: e.target.value })} />
        <input className="endpoint-description" aria-label="Endpoint description" value={endpoint.description} placeholder="Endpoint description" onChange={(e) => update({ ...endpoint, description: e.target.value })} />
        <button className="icon-button danger-button" aria-label="Delete endpoint" title="Delete endpoint" onClick={() => {
          if (window.confirm(`Delete ${endpoint.method} ${endpoint.path} and all its cases?`)) remove(endpoint.id)
        }}><Trash2 size={18} /></button>
      </div>
      <div className="case-workbench">
        <section className="case-list" aria-label="Response cases">
          <div className="case-list-heading"><h2>Cases ({cases.length})</h2><button className="btn-link" onClick={addCase}><Plus size={17} />Add case</button></div>
          <div className="case-items">
            {cases.map((c) => (
              <button key={c.id} className={`case-item${selectedCase?.id === c.id ? ' active' : ''}`} aria-pressed={selectedCase?.id === c.id} onClick={() => setSelectedCaseId(c.id)}>
                <span><strong>{c.name || 'Untitled case'}</strong><small>Priority {c.priority} · {c.response.status}</small></span>
                <GripVertical size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
          {cases.length === 0 && <p className="case-empty">Add a case to define a response for this endpoint.</p>}
        </section>
        {selectedCase ? <CaseEditor key={selectedCase.id} case={selectedCase} onChange={updateCase} onDelete={() => {
          update({ ...endpoint, cases: endpoint.cases.filter((c) => c.id !== selectedCase.id) })
        }} /> : <div className="empty-state"><h2>No response cases</h2><p>Add a case, then configure its matching rules and response.</p><button className="btn" onClick={addCase}><Plus size={16} />Add case</button></div>}
      </div>
    </>
  )
}

export default function EndpointEditor() {
  const selectedId = useStore((s) => s.selectedEndpointId)
  const revision = useStore((s) => s.revision)
  const endpoint = useStore((s) => s.config?.endpoints?.find((ep) => ep.id === selectedId))
  return endpoint ? <EndpointDetails key={`${endpoint.id}-${revision}`} endpoint={endpoint} /> : (
    <div className="empty-state"><h1>Your API workspace</h1><p>Add an endpoint to define request matching rules and mock responses, or import an existing YAML configuration.</p></div>
  )
}
