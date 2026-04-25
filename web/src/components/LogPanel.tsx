import { useState, useEffect, useCallback } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { getLogs, clearLogs, type LogEntry } from '../lib/api'
import { useStore } from '../store/useStore'

const methodColors: Record<string, { bg: string; text: string }> = {
  GET: { bg: 'rgba(59,130,246,0.15)', text: '#60A5FA' },
  POST: { bg: 'rgba(34,197,94,0.15)', text: '#4ADE80' },
  PUT: { bg: 'rgba(234,179,8,0.15)', text: '#FACC15' },
  PATCH: { bg: 'rgba(249,115,22,0.15)', text: '#FB923C' },
  DELETE: { bg: 'rgba(239,68,68,0.15)', text: '#F87171' },
  HEAD: { bg: 'rgba(113,113,122,0.15)', text: '#A1A1AA' },
  OPTIONS: { bg: 'rgba(113,113,122,0.15)', text: '#A1A1AA' },
}

function MethodBadge({ method }: { method: string }) {
  const colors = methodColors[method] ?? methodColors.OPTIONS
  return (
    <span
      className="inline-block font-mono text-[10px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0"
      style={{ background: colors.bg, color: colors.text }}
    >
      {method}
    </span>
  )
}

function StatusBadge({ status }: { status: number }) {
  let color = 'var(--muted)'
  if (status >= 200 && status < 300) color = '#4ADE80'
  else if (status >= 400 && status < 500) color = '#FACC15'
  else if (status >= 500) color = '#F87171'

  return (
    <span className="font-mono text-[10px] font-bold shrink-0" style={{ color }}>
      {status}
    </span>
  )
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function LogPanel() {
  const [expanded, setExpanded] = useState(false)
  const [entries, setEntries] = useState<LogEntry[]>([])
  const status = useStore((s) => s.status)
  const running = status?.running ?? false

  const fetchLogs = useCallback(async () => {
    if (!running) return
    try {
      const data = await getLogs()
      setEntries(data)
    } catch {
      // ignore polling errors
    }
  }, [running])

  useEffect(() => {
    if (!running) {
      setEntries([])
      return
    }
    fetchLogs()
    const id = setInterval(fetchLogs, 2000)
    return () => clearInterval(id)
  }, [running, fetchLogs])

  const handleClear = async () => {
    try {
      await clearLogs()
      setEntries([])
    } catch {
      // ignore
    }
  }

  const count = entries.length

  return (
    <div
      className="shrink-0"
      style={{ borderTop: '1px solid var(--border)' }}
    >
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 cursor-pointer hover:opacity-80 transition-opacity"
      >
        <div className="flex items-center gap-2">
          <span
            className="font-mono text-xs uppercase tracking-wider"
            style={{ color: 'var(--muted)' }}
          >
            Logs
          </span>
          {count > 0 && (
            <span
              className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
              style={{ background: 'rgba(34,197,94,0.15)', color: '#4ADE80' }}
            >
              {count}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {expanded && count > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                handleClear()
              }}
              className="p-0.5 rounded cursor-pointer hover:opacity-80 transition-opacity"
              title="Clear logs"
            >
              <X size={14} style={{ color: 'var(--muted)' }} />
            </button>
          )}
          {expanded ? (
            <ChevronUp size={14} style={{ color: 'var(--muted)' }} />
          ) : (
            <ChevronDown size={14} style={{ color: 'var(--muted)' }} />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-2 pb-2 overflow-y-auto" style={{ maxHeight: '16rem' }}>
          {count === 0 ? (
            <div
              className="text-xs text-center py-4 font-mono"
              style={{ color: 'var(--muted)' }}
            >
              No requests yet
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="py-1.5 px-2"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MethodBadge method={entry.method} />
                    <span
                      className="font-mono text-xs truncate"
                      style={{ color: 'var(--text)' }}
                    >
                      {entry.path}
                    </span>
                  </div>
                  <StatusBadge status={entry.status} />
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <span
                    className="font-mono text-[10px] truncate"
                    style={{ color: 'var(--muted)' }}
                  >
                    {entry.matchedCase}
                  </span>
                  <span
                    className="font-mono text-[10px] shrink-0"
                    style={{ color: 'var(--muted)' }}
                  >
                    {entry.latency}ms
                  </span>
                </div>
                <div
                  className="font-mono text-[10px]"
                  style={{ color: 'var(--muted)', opacity: 0.5 }}
                >
                  {formatTime(entry.timestamp)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
