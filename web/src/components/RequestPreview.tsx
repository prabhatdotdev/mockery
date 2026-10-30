import { useRef, useState } from 'react'
import { Copy, ScrollText } from 'lucide-react'
import type { Endpoint } from '../lib/api'
import { buildCurlRequest } from '../lib/curl'
import { useStore } from '../store/useStore'

export default function RequestPreview({ endpoint }: { endpoint: Endpoint }) {
  const server = useStore((s) => s.config?.server)
  const status = useStore((s) => s.status)
  const saving = useStore((s) => s.saving > 0)
  const unsaved = useStore((s) => Object.keys(s.saveErrors).length > 0)
  const busy = useStore((s) => s.busy)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const input = useRef<HTMLTextAreaElement>(null)
  const [feedback, setFeedback] = useState({ command: '', message: '' })
  if (!server) return null
  const command = buildCurlRequest(endpoint, server)
  const pending = status?.running && status.pendingChanges
  const disabled = saving || unsaved || busy || pending
  const needsValues = /[{}*]/.test(endpoint.path) || endpoint.cases.some((c) => c.match.auth || Object.keys(c.match.query ?? {}).length || Object.keys(c.match.headers ?? {}).length || Object.keys(c.match.body ?? {}).length)

  return (
    <section className="request-preview" aria-label="Try this endpoint">
      <div className="request-preview-heading"><div><h2>Try this endpoint</h2>
        <p className="help-text">{unsaved ? 'Resolve the save errors before trying this configuration.' : saving ? 'Wait for your changes to save.' : pending ? 'Restart the server to use this request with your updated configuration.' : !status?.running ? 'Choose Start server, then run this request in your terminal.' : 'Run this request in your terminal to see your mock response.'}</p>
      </div><button className="btn" disabled={disabled} onClick={async () => {
        try { await navigator.clipboard.writeText(command); setFeedback({ command, message: 'Request copied.' }) }
        catch { input.current?.focus(); input.current?.select(); setFeedback({ command, message: 'Could not copy automatically. The request is selected; copy it manually.' }) }
      }}><Copy size={16} aria-hidden="true" />Copy request</button></div>
      <textarea ref={input} className="request-command mono" aria-label="cURL request" readOnly value={command} rows={2} spellCheck={false} />
      <div className="request-preview-footer"><p className="help-text">{needsValues ? 'Replace route parameters and add any query, header or body values required by your Match rules.' : 'No extra headers, query parameters or tokens needed.'}</p>{view !== 'logs' && <button className="btn-link" onClick={() => setView('logs')}><ScrollText size={15} aria-hidden="true" />View request logs</button>}</div>
      <p className="help-text copy-feedback" role="status" aria-live="polite">{feedback.command === command ? feedback.message : ''}</p>
    </section>
  )
}
