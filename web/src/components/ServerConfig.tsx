import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import type { Server } from '../lib/api'

export default function ServerConfig() {
  const server = useStore((s) => s.config?.server)
  const setServer = useStore((s) => s.setServer)

  const [local, setLocal] = useState<Server | null>(null)

  useEffect(() => {
    if (server) setLocal(server)
  }, [server])

  const handleChange = (next: Server) => {
    setLocal(next)
    setServer(next)
  }

  if (!local) return null

  return (
    <div className="mb-6">
      <div className="font-mono text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
        Server
      </div>
      <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Port</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={local.port}
              onChange={(e) => handleChange({ ...local, port: Number(e.target.value) })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Prefix</label>
            <input
              type="text"
              value={local.prefix}
              onChange={(e) => handleChange({ ...local, prefix: e.target.value })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
        </div>

        <div className="mb-4">
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>
            <input
              type="checkbox"
              checked={local.cors.enabled}
              onChange={(e) => handleChange({ ...local, cors: { ...local.cors, enabled: e.target.checked } })}
              className="cursor-pointer"
            />
            CORS Enabled
          </label>
        </div>

        <div className="mb-4">
          <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>CORS Origins (comma-separated)</label>
          <input
            type="text"
            value={local.cors.origins.join(', ')}
            onChange={(e) => {
              const origins = e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
              handleChange({ ...local, cors: { ...local.cors, origins } })
            }}
            className="w-full rounded px-3 py-2 text-sm focus:outline-none"
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Latency Min (ms)</label>
            <input
              type="number"
              min={0}
              value={local.latency.min}
              onChange={(e) => handleChange({ ...local, latency: { ...local.latency, min: Number(e.target.value) } })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Latency Max (ms)</label>
            <input
              type="number"
              min={0}
              value={local.latency.max}
              onChange={(e) => handleChange({ ...local, latency: { ...local.latency, max: Number(e.target.value) } })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
