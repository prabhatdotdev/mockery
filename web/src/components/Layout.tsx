import { Circle, Info, List, LockKeyhole, Settings, ScrollText, X } from 'lucide-react'
import { useStore, type View } from '../store/useStore'
import ServerConfig from './ServerConfig'
import AuthConfig from './AuthConfig'
import EndpointList from './EndpointList'
import EndpointEditor from './EndpointEditor'
import Toolbar from './Toolbar'
import LogPanel from './LogPanel'

const navigation = [
  { id: 'endpoints', label: 'Endpoints', icon: List },
  { id: 'server', label: 'Server settings', icon: Settings },
  { id: 'auth', label: 'Authentication', icon: LockKeyhole },
  { id: 'logs', label: 'Request logs', icon: ScrollText },
] as const

export default function Layout() {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const status = useStore((s) => s.status)
  const busy = useStore((s) => s.busy)
  const loading = useStore((s) => s.loading)
  const error = useStore((s) => s.error)
  const unsaved = useStore((s) => Object.keys(s.saveErrors).length > 0)
  const clearError = useStore((s) => s.clearError)
  const start = useStore((s) => s.startMockServer)
  const stop = useStore((s) => s.stopMockServer)
  const restart = useStore((s) => s.restartMockServer)
  const refreshStatus = useStore((s) => s.refreshStatus)
  const running = status?.running ?? false
  useEffect(() => {
    const interval = setInterval(refreshStatus, 2000)
    return () => clearInterval(interval)
  }, [refreshStatus])
  const content: Record<View, React.ReactNode> = {
    endpoints: <EndpointEditor />, server: <ServerConfig />, auth: <AuthConfig />, logs: <LogPanel />,
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="wordmark">mockery</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item${view === id ? ' active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
              <Icon size={20} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
        <EndpointList />
        <Toolbar />
      </aside>
      <div className="workspace">
        <header className={`topbar${status?.pendingChanges ? ' has-pending' : ''}`}>
          <span className={`server-status${running ? ' running' : ''}`} role="status">
            <Circle size={11} aria-hidden="true" />{running ? `Running on :${status?.port}` : 'Stopped'}
          </span>
          {running && status?.pendingChanges && <button className="btn btn-primary" disabled={busy || unsaved} onClick={restart}>Restart server</button>}
          <button className={`btn${running ? '' : ' btn-primary'}`} disabled={busy || loading || (!running && unsaved)} onClick={running ? stop : start}>
            {busy ? 'Please wait…' : running ? 'Stop server' : 'Start server'}
          </button>
        </header>
        {error && <div className="app-notice" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={clearError}><X size={18} /></button></div>}
        <main className="workspace-content">
          {loading ? <div className="empty-state" role="status">Loading configuration…</div> : content[view]}
          {!loading && (status?.pendingChanges || unsaved || view !== 'logs') && <p className={`restart-note${status?.pendingChanges || unsaved ? ' pending' : ''}`} role="status"><Info size={17} aria-hidden="true" />{unsaved ? 'Some changes are not saved. Correct the configuration errors before restarting.' : status?.pendingChanges ? 'Changes pending. Restart the server to apply the saved configuration.' : 'Restart the server to apply configuration changes.'}</p>}
        </main>
      </div>
    </div>
  )
}
import { useEffect } from 'react'
