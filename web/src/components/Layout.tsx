import { Circle, CircleAlert, CircleCheck, List, LoaderCircle, LockKeyhole, RotateCw, Settings, ScrollText, X } from 'lucide-react'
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
  const configLoaded = useStore((s) => s.config !== null)
  const saving = useStore((s) => s.saving > 0)
  const error = useStore((s) => s.error)
  const saveErrors = useStore((s) => s.saveErrors)
  const unsaved = Object.keys(saveErrors).length > 0
  const retrySaves = useStore((s) => s.retrySaves)
  const clearError = useStore((s) => s.clearError)
  const start = useStore((s) => s.startMockServer)
  const stop = useStore((s) => s.stopMockServer)
  const restart = useStore((s) => s.restartMockServer)
  const refreshStatus = useStore((s) => s.refreshStatus)
  const running = status?.running ?? false
  const saveState = saving ? 'saving' : unsaved ? 'failed' : 'saved'
  const SaveIcon = saving ? LoaderCircle : unsaved ? CircleAlert : CircleCheck
  useEffect(() => {
    const interval = setInterval(refreshStatus, 2000)
    return () => clearInterval(interval)
  }, [refreshStatus])
  const content: Record<View, React.ReactNode> = {
    endpoints: <EndpointEditor />, server: <ServerConfig />, auth: <AuthConfig />, logs: <LogPanel />,
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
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
        <header className="topbar">
          {configLoaded && !loading && <span className={`save-status ${saveState}`} role="status" aria-live="polite" aria-atomic="true">
            <SaveIcon size={17} aria-hidden="true" />{saving ? 'Saving…' : unsaved ? 'Save failed' : 'Saved'}
          </span>}
          <div className="server-controls">
            <span className={`server-status${running ? ' running' : ''}`} role="status">
              <Circle size={11} aria-hidden="true" />{running ? `Running on :${status?.port}` : 'Stopped'}
            </span>
            {running && status?.pendingChanges && <button className="btn btn-primary" disabled={busy || saving || unsaved} onClick={restart}>Restart server</button>}
            <button className={`btn${running ? '' : ' btn-primary'}`} disabled={busy || loading || (!running && (saving || unsaved))} onClick={running ? stop : start}>
              {busy ? 'Please wait…' : running ? 'Stop server' : 'Start server'}
            </button>
          </div>
        </header>
        {unsaved && <div className="app-notice save-failure" role="alert">
          <CircleAlert size={20} aria-hidden="true" />
          <div className="notice-copy"><strong>Save failed</strong><p>Your edits are kept in this session. Retry saving, or correct the error and try again.</p>
            <ul>{Object.entries(saveErrors).map(([key, message]) => <li key={key}>{message}</li>)}</ul>
          </div>
          <button className="btn" disabled={saving} onClick={retrySaves}><RotateCw size={16} aria-hidden="true" />{saving ? 'Retrying…' : 'Retry save'}</button>
        </div>}
        {error && !Object.values(saveErrors).includes(error) && <div className="app-notice" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={clearError}><X size={18} /></button></div>}
        {running && status?.pendingChanges && !saving && !unsaved && <div className="runtime-notice" role="status">
          <RotateCw size={20} aria-hidden="true" /><div><strong>Restart required</strong><p>Saved changes are not active yet. Restart the server to apply them.</p></div>
        </div>}
        <main id="main-content" className="workspace-content" tabIndex={-1}>
          {loading ? <div className="empty-state" role="status">Loading configuration…</div> : content[view]}
        </main>
      </div>
    </div>
  )
}
import { useEffect } from 'react'
