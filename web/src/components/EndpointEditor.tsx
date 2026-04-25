import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Endpoint, Case } from '../lib/api'
import CaseEditor from './CaseEditor'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

export default function EndpointEditor() {
  const selectedEndpointId = useStore((s) => s.selectedEndpointId)
  const endpoint = useStore((s) =>
    s.config?.endpoints.find((ep) => ep.id === selectedEndpointId)
  )
  const editEndpoint = useStore((s) => s.editEndpoint)
  const removeEndpoint = useStore((s) => s.removeEndpoint)

  const [local, setLocal] = useState<Endpoint | null>(null)

  useEffect(() => {
    if (endpoint) setLocal(endpoint)
  }, [endpoint])

  const handleChange = (next: Endpoint) => {
    setLocal(next)
    if (selectedEndpointId) {
      editEndpoint(selectedEndpointId, next)
    }
  }

  const handleDelete = () => {
    if (selectedEndpointId) {
      removeEndpoint(selectedEndpointId)
    }
  }

  const addCase = () => {
    if (!local) return
    const newCase: Case = {
      id: crypto.randomUUID(),
      name: 'New Case',
      priority: local.cases.length + 1,
      match: {},
      response: { status: 200, headers: {}, body: {} },
    }
    handleChange({ ...local, cases: [...local.cases, newCase] })
  }

  const updateCase = (index: number, updated: Case) => {
    if (!local) return
    const cases = local.cases.map((c, i) => (i === index ? updated : c))
    handleChange({ ...local, cases })
  }

  // const removeCase = (index: number) => {
  //   if (!local) return
  //   const cases = local.cases.filter((_, i) => i !== index)
  //   handleChange({ ...local, cases })
  // }

  if (!local || !selectedEndpointId) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-sm" style={{ color: 'var(--muted)' }}>
          Select an endpoint to edit
        </div>
      </div>
    )
  }

  const inputBase = 'w-full rounded px-3 py-2 text-sm focus:outline-none'
  const inputStyle = {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    color: 'var(--text)',
  } as React.CSSProperties

  return (
    <div className="max-w-3xl mx-auto py-6 px-2">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div className="text-lg font-semibold" style={{ color: 'var(--text)' }}>
          Edit Endpoint
        </div>
        <button
          onClick={handleDelete}
          className="p-2 rounded border text-xs cursor-pointer transition-colors hover:opacity-80"
          style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
          title="Delete endpoint"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* Field group card */}
      <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="flex gap-4 mb-4">
          <div className="w-32 shrink-0">
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Method</label>
            <select
              value={local.method}
              onChange={(e) => handleChange({ ...local, method: e.target.value })}
              className={`${inputBase} cursor-pointer`}
              style={inputStyle}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Path</label>
            <input
              type="text"
              value={local.path}
              onChange={(e) => handleChange({ ...local, path: e.target.value })}
              className={inputBase}
              style={inputStyle}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Description</label>
          <input
            type="text"
            value={local.description}
            onChange={(e) => handleChange({ ...local, description: e.target.value })}
            className={inputBase}
            style={inputStyle}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
          />
        </div>
      </div>

      {/* Cases section */}
      <div>
        <div className="flex justify-between items-center mb-3">
          <div className="font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Cases
          </div>
          <button
            onClick={addCase}
            className="px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors hover:opacity-80"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            Add Case
          </button>
        </div>

        {local.cases.length === 0 ? (
          <div className="text-sm text-center py-8" style={{ color: 'var(--muted)' }}>
            No cases yet
          </div>
        ) : (
          local.cases.map((c, i) => (
            <CaseEditor
              key={c.id}
              case={c}
              onChange={(updated) => updateCase(i, updated)}
            />
          ))
        )}
      </div>
    </div>
  )
}
