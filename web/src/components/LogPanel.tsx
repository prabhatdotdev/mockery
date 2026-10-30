import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { getLogs, clearLogs, type LogEntry } from '../lib/api'
import { useStore } from '../store/useStore'
import RequestPreview from './RequestPreview'

export default function LogPanel() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [error, setError] = useState('')
  const endpoint = useStore((s) => s.config?.endpoints?.[0])
  const setView = useStore((s) => s.setView)
  useEffect(() => {
    let active = true
    let fetching = false
    const refresh = async () => {
      if (fetching) return
      fetching = true
      try {
        const logs = await getLogs()
        if (active) { setEntries(logs ?? []); setError('') }
      } catch { if (active) setError('Could not load request logs. Retrying…') }
      finally { fetching = false }
    }
    void refresh()
    const interval = setInterval(refresh, 2000)
    return () => { active = false; clearInterval(interval) }
  }, [])

  return (
    <div className="settings-page">
      <div className="page-heading logs-heading"><div><h1>Request logs</h1><p>Recent requests to your mock endpoints. Updated every two seconds.</p></div>
        <button className="btn" disabled={entries.length === 0} onClick={async () => {
          try { await clearLogs(); setEntries([]); setError('') }
          catch { setError('Could not clear request logs. Please try again.') }
        }}><Trash2 size={16} />Clear logs</button>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {entries.length === 0 ? <>
        <div className="empty-state logs-empty"><h2>{endpoint ? 'No requests yet' : 'Set up your first endpoint'}</h2><p>{endpoint ? 'Send the request below to your mock server. Its status, response case and latency will appear here.' : 'Load the example project or create an endpoint, then start your server and send a request.'}</p>
          {!endpoint && <button className="btn btn-primary" onClick={() => setView('endpoints')}>Set up endpoints</button>}
        </div>
        {endpoint && <RequestPreview endpoint={endpoint} />}
      </> : <div className="table-scroll"><table className="log-table">
        <thead><tr><th scope="col">Time</th><th scope="col">Method</th><th scope="col">Path</th><th scope="col">Status</th><th scope="col">Matched case</th><th scope="col">Latency</th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <td>{new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}</td>
          <td><span className="method-badge">{entry.method}</span></td><td className="mono">{entry.path}</td>
          <td className={`log-status${entry.status >= 400 ? ' error' : ''}`}>{entry.status}</td><td>{entry.matchedCase}</td><td>{entry.latency} ms</td>
        </tr>)}</tbody>
      </table></div>}
    </div>
  )
}
