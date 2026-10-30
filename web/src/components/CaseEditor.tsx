import { useId, useRef, useState } from 'react'
import { MoreVertical, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Case } from '../lib/api'
import KeyValueBuilder from './KeyValueBuilder'
import JsonBodyEditor from './JsonBodyEditor'

interface Props { case: Case; onChange: (next: Case) => void; onDelete: () => void }

export default function CaseEditor({ case: c, onChange, onDelete }: Props) {
  const [tab, setTab] = useState<'match' | 'response'>('response')
  const [menuOpen, setMenuOpen] = useState(false)
  const tabs = useRef<HTMLDivElement>(null)
  const actionsButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  const auth = useStore((s) => s.config?.auth)
  const hasLatency = c.response.latency != null
  return (
    <section className="case-detail" aria-label="Case editor">
      <div className="case-detail-header">
        <input className="case-name" aria-label="Case name" value={c.name} placeholder="Untitled case" onChange={(e) => onChange({ ...c, name: e.target.value })} />
        <label className="priority-field">Priority<input type="number" value={c.priority} onChange={(e) => onChange({ ...c, priority: Number(e.target.value) })} /></label>
        <div className="case-menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false) }} onKeyDown={(e) => {
          if (e.key === 'Escape' && menuOpen) { e.preventDefault(); setMenuOpen(false); actionsButton.current?.focus() }
        }}>
          <button ref={actionsButton} className="icon-button" aria-label="Case actions" aria-expanded={menuOpen} aria-controls={menuOpen ? `${id}-actions` : undefined} onClick={() => setMenuOpen(!menuOpen)}><MoreVertical size={19} /></button>
          {menuOpen && <div id={`${id}-actions`} className="case-menu-popover"><button onClick={() => {
            if (window.confirm(`Delete case “${c.name || 'Untitled case'}”?`)) onDelete()
            else actionsButton.current?.focus()
            setMenuOpen(false)
          }}><Trash2 size={16} />Delete case</button></div>}
        </div>
      </div>
      <div className="editor-tabs" role="tablist" aria-label="Case configuration" ref={tabs} onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          const next = e.key === 'Home' ? 'match' : e.key === 'End' ? 'response' : tab === 'match' ? 'response' : 'match'
          setTab(next)
          tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next === 'match' ? 0 : 1]?.focus()
        }
      }}>
        {(['match', 'response'] as const).map((name) => <button key={name} id={`${id}-${name}-tab`} role="tab" aria-selected={tab === name} aria-controls={`${id}-${name}-panel`} tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)}>{name === 'match' ? 'Match rules' : 'Response'}</button>)}
      </div>
      <div id={`${id}-response-panel`} className="tab-panel" role="tabpanel" aria-labelledby={`${id}-response-tab`} hidden={tab !== 'response'}>
        <div className="response-fields">
          <label className="field"><span>Status code</span><input type="number" min={100} max={599} value={c.response.status} onChange={(e) => onChange({ ...c, response: { ...c.response, status: Number(e.target.value) } })} /></label>
          <KeyValueBuilder label="Response headers" value={c.response.headers ?? {}} onChange={(headers) => onChange({ ...c, response: { ...c.response, headers } })} keyPlaceholder="Content-Type" valuePlaceholder="application/json" addLabel="Add header" />
        </div>
        <JsonBodyEditor value={c.response.body} onChange={(body) => onChange({ ...c, response: { ...c.response, body } })} />
        <div className="response-latency">
          <label className="checkbox-label"><input type="checkbox" checked={hasLatency} onChange={(e) => {
            const response = { ...c.response }
            if (e.target.checked) response.latency = { min: 0, max: 0 }
            else delete response.latency
            onChange({ ...c, response })
          }} />Response latency override</label>
          {!hasLatency && <span className="help-text">Uses the server’s default latency.</span>}
          {c.response.latency && <div className="latency-fields">
            <label className="field"><span>Min (ms)</span><input type="number" min={0} value={c.response.latency.min} onChange={(e) => {
              const min = Math.max(0, Number(e.target.value))
              onChange({ ...c, response: { ...c.response, latency: { min, max: Math.max(min, c.response.latency!.max) } } })
            }} /></label>
            <label className="field"><span>Max (ms)</span><input type="number" min={c.response.latency.min} key={c.response.latency.min} defaultValue={c.response.latency.max} onBlur={(e) => {
              if (e.currentTarget.reportValidity() && e.target.value) onChange({ ...c, response: { ...c.response, latency: { min: c.response.latency!.min, max: Number(e.target.value) } } })
            }} /></label>
          </div>}
        </div>
      </div>
      <div id={`${id}-match-panel`} className="tab-panel" role="tabpanel" aria-labelledby={`${id}-match-tab`} hidden={tab !== 'match'}>
        <div className="match-fields">
          <p className="help-text">All specified rules must match. Cases are evaluated from the lowest priority number.</p>
          {auth?.enabled ? <label className="field"><span>Auth token</span><select value={c.match.auth ?? ''} onChange={(e) => onChange({ ...c, match: { ...c.match, auth: e.target.value || undefined } })}>
            <option value="">Any token</option>{(auth.tokens ?? []).map((t, index) => <option key={index} value={t.label}>{t.label || 'Unlabelled token'}</option>)}
          </select></label> : <p className="help-text">Configure tokens in Authentication to add an auth rule.</p>}
          <KeyValueBuilder label="Query parameters" value={c.match.query ?? {}} onChange={(query) => onChange({ ...c, match: { ...c.match, query } })} valuePlaceholder="^admin$" addLabel="Add query parameter" emptyText="No query parameters required." />
          <KeyValueBuilder label="Request headers" value={c.match.headers ?? {}} onChange={(headers) => onChange({ ...c, match: { ...c.match, headers } })} keyPlaceholder="X-Request-Id" addLabel="Add header rule" emptyText="No request headers required." />
          <KeyValueBuilder label="Request body (GJSON path)" value={c.match.body ?? {}} onChange={(body) => onChange({ ...c, match: { ...c.match, body } })} keyPlaceholder="user.role" valuePlaceholder="^admin$" addLabel="Add body rule" emptyText="Match a JSON field against a regular expression." />
        </div>
      </div>
    </section>
  )
}
