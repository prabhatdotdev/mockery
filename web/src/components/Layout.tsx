import { useStore } from '../store/useStore'
import ConfigPanel from './ConfigPanel'
import EndpointList from './EndpointList'
import EndpointEditor from './EndpointEditor'
import Toolbar from './Toolbar'
import LogPanel from './LogPanel'

function StatusPill() {
  const status = useStore((s) => s.status)
  const running = status?.running ?? false
  const port = status?.port ?? 0

  return (
    <div className="flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
      <span
        className="inline-block w-2 h-2 rounded-full"
        style={{ background: running ? 'var(--accent)' : 'var(--muted)' }}
      />
      {running ? `Running :${port}` : 'Stopped'}
    </div>
  )
}

function StartStopButton() {
  const status = useStore((s) => s.status)
  const startMockServer = useStore((s) => s.startMockServer)
  const stopMockServer = useStore((s) => s.stopMockServer)
  const running = status?.running ?? false

  if (running) {
    return (
      <button
        onClick={stopMockServer}
        className="px-3 py-1 rounded border text-xs font-medium cursor-pointer transition-colors hover:opacity-80"
        style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
      >
        Stop
      </button>
    )
  }

  return (
    <button
      onClick={startMockServer}
      className="px-3 py-1 rounded border text-xs font-medium cursor-pointer transition-colors hover:opacity-80"
      style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
    >
      Start
    </button>
  )
}

export default function Layout() {
  const config = useStore((s) => s.config)
  const selectedEndpointId = useStore((s) => s.selectedEndpointId)
  const version = config?.version ?? ''

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* Top Bar */}
      <div
        className="h-12 flex items-center justify-between px-4 shrink-0"
        style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-base" style={{ color: 'var(--accent)' }}>
            mockery
          </span>
          {version && (
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {version}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <StatusPill />
          <StartStopButton />
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-row overflow-hidden">
        {/* Sidebar */}
        <div
          className="w-[260px] flex flex-col overflow-hidden shrink-0"
          style={{ background: 'var(--surface)', borderRight: '1px solid var(--border)' }}
        >
          <div className="flex-1 overflow-hidden flex flex-col">
            <EndpointList />
          </div>
          <Toolbar />
          <LogPanel />
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6" style={{ background: 'var(--bg)' }}>
          {selectedEndpointId === null ? (
            <ConfigPanel />
          ) : (
            <EndpointEditor />
          )}
        </div>
      </div>
    </div>
  )
}
