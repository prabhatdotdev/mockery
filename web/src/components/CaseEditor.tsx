import { useState, useCallback } from 'react'
import { GripVertical, ChevronDown, ChevronUp } from 'lucide-react'
import Editor from '@monaco-editor/react'
import { useStore } from '../store/useStore'
import type { Case } from '../lib/api'
import KeyValueBuilder from './KeyValueBuilder'

interface CaseEditorProps {
  case: Case
  onChange: (updated: Case) => void
}

function statusBorderColor(status: number): string {
  if (status >= 200 && status < 300) return '#00FF88'
  if (status >= 300 && status < 400) return '#3B82F6'
  if (status >= 400 && status < 500) return '#EAB308'
  return '#EF4444'
}

export default function CaseEditor({ case: c, onChange }: CaseEditorProps) {
  const [expanded, setExpanded] = useState(false)
  const [jsonError, setJsonError] = useState(false)

  const auth = useStore((s) => s.config?.auth)
  const authEnabled = auth?.enabled ?? false
  const tokens = auth?.tokens ?? []

  const bodyJson = c.response.body !== undefined
    ? JSON.stringify(c.response.body, null, 2)
    : '{}'

  const handleBodyChange = useCallback((value: string | undefined) => {
    const text = value ?? '{}'
    try {
      const parsed = JSON.parse(text)
      setJsonError(false)
      onChange({
        ...c,
        response: { ...c.response, body: parsed },
      })
    } catch {
      setJsonError(true)
    }
  }, [c, onChange])

  const hasLatency = c.response.latency !== undefined && c.response.latency !== null

  const inputStyle: React.CSSProperties = {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    color: 'var(--text)',
  }

  const statusColor = statusBorderColor(c.response.status)

  return (
    <div
      className="rounded-xl mb-3 overflow-hidden"
      style={{ border: '1px solid var(--border)' }}
    >
      {/* Header Row */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left px-4 py-3 flex items-center justify-between cursor-pointer"
        style={{ background: 'var(--surface)' }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <GripVertical size={14} style={{ color: 'var(--muted)' }} className="shrink-0" />
          <input
            type="number"
            value={c.priority}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              onChange({ ...c, priority: Number(e.target.value) })
            }
            className="w-12 rounded px-1.5 py-1 text-xs font-mono text-center focus:outline-none shrink-0"
            style={{ background: 'transparent', border: '1px solid transparent', color: 'var(--muted)' }}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'transparent')}
          />
          <input
            type="text"
            value={c.name}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onChange({ ...c, name: e.target.value })}
            className="flex-1 min-w-0 text-sm font-medium focus:outline-none bg-transparent truncate"
            style={{ color: 'var(--text)' }}
          />
        </div>
        <div className="flex items-center gap-3 shrink-0 ml-3">
          <span
            className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
            style={{ background: 'var(--border)', color: 'var(--muted)' }}
          >
            {c.response.status}
          </span>
          {expanded ? (
            <ChevronUp size={14} style={{ color: 'var(--muted)' }} />
          ) : (
            <ChevronDown size={14} style={{ color: 'var(--muted)' }} />
          )}
        </div>
      </button>

      {/* Expanded Body */}
      {expanded && (
        <div className="p-4" style={{ background: 'var(--surface)' }}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* LEFT COLUMN — MATCH */}
            <div>
              <div className="font-mono text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
                Match
              </div>

              {authEnabled && (
                <div className="mb-3">
                  <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                    Auth Token
                  </label>
                  <select
                    value={c.match.auth ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...c,
                        match: { ...c.match, auth: e.target.value || undefined },
                      })
                    }
                    className="w-full rounded px-3 py-2 text-sm focus:outline-none cursor-pointer"
                    style={inputStyle}
                    onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                    onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                  >
                    <option value="">— none —</option>
                    {tokens.map((t) => (
                      <option key={t.label} value={t.label}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <KeyValueBuilder
                label="Query Params"
                value={c.match.query ?? {}}
                onChange={(v) => onChange({ ...c, match: { ...c.match, query: v } })}
              />

              <KeyValueBuilder
                label="Headers"
                value={c.match.headers ?? {}}
                onChange={(v) => onChange({ ...c, match: { ...c.match, headers: v } })}
              />

              <KeyValueBuilder
                label="Body (JSONPath)"
                value={c.match.body ?? {}}
                onChange={(v) => onChange({ ...c, match: { ...c.match, body: v } })}
                keyPlaceholder="$.user.role"
                valuePlaceholder="admin"
              />
            </div>

            {/* RIGHT COLUMN — RESPONSE */}
            <div>
              <div className="font-mono text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
                Response
              </div>

              <div className="mb-3">
                <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                  Status Code
                </label>
                <input
                  type="number"
                  min={100}
                  max={599}
                  value={c.response.status}
                  onChange={(e) =>
                    onChange({
                      ...c,
                      response: { ...c.response, status: Number(e.target.value) },
                    })
                  }
                  className="w-24 rounded px-3 py-2 text-sm font-mono focus:outline-none"
                  style={{
                    ...inputStyle,
                    borderColor: statusColor,
                  }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = statusColor)}
                  onBlur={(e) => (e.currentTarget.style.borderColor = statusColor)}
                />
              </div>

              <KeyValueBuilder
                label="Response Headers"
                value={c.response.headers ?? {}}
                onChange={(v) =>
                  onChange({
                    ...c,
                    response: { ...c.response, headers: v },
                  })
                }
              />

              <div className="mb-3">
                <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                  Body (JSON)
                </label>
                <div
                  className="rounded overflow-hidden"
                  style={{
                    border: `1px solid ${jsonError ? 'var(--danger)' : 'var(--border)'}`,
                  }}
                >
                  <Editor
                    height="200px"
                    language="json"
                    theme="vs-dark"
                    value={bodyJson}
                    onChange={handleBodyChange}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 12,
                      lineNumbers: 'off',
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      folding: false,
                    }}
                  />
                </div>
                {jsonError && (
                  <div className="text-[11px] mt-1" style={{ color: 'var(--danger)' }}>
                    Invalid JSON — fix to save
                  </div>
                )}
              </div>

              {/* Latency Override */}
              <div className="mt-3">
                <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>
                  <input
                    type="checkbox"
                    checked={hasLatency}
                    onChange={(e) => {
                      if (e.target.checked) {
                        onChange({
                          ...c,
                          response: {
                            ...c.response,
                            latency: { min: 0, max: 0 },
                          },
                        })
                      } else {
                        const next = { ...c, response: { ...c.response } }
                        delete next.response.latency
                        onChange(next)
                      }
                    }}
                    className="cursor-pointer"
                  />
                  Override Latency
                </label>

                {hasLatency && c.response.latency && (
                  <div className="flex gap-3 mt-2 ml-5">
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--muted)' }}>
                        Min (ms)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={c.response.latency.min}
                        onChange={(e) =>
                          onChange({
                            ...c,
                            response: {
                              ...c.response,
                              latency: {
                                ...c.response.latency!,
                                min: Number(e.target.value),
                              },
                            },
                          })
                        }
                        className="w-20 rounded px-2.5 py-1.5 text-xs focus:outline-none"
                        style={inputStyle}
                        onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                        onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--muted)' }}>
                        Max (ms)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={c.response.latency.max}
                        onChange={(e) =>
                          onChange({
                            ...c,
                            response: {
                              ...c.response,
                              latency: {
                                ...c.response.latency!,
                                max: Number(e.target.value),
                              },
                            },
                          })
                        }
                        className="w-20 rounded px-2.5 py-1.5 text-xs focus:outline-none"
                        style={inputStyle}
                        onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                        onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
