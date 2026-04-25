import { useStore } from '../store/useStore'
import type { Endpoint } from '../lib/api'

const EMPTY: Endpoint[] = []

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

export default function EndpointList() {
  const endpoints = useStore((s) => s.config?.endpoints ?? EMPTY)
  const selectedEndpointId = useStore((s) => s.selectedEndpointId)
  const addEndpoint = useStore((s) => s.addEndpoint)
  const selectEndpoint = useStore((s) => s.selectEndpoint)

  const handleAdd = () => {
    const newEndpoint: Endpoint = {
      id: crypto.randomUUID(),
      method: 'GET',
      path: '/new-endpoint',
      description: '',
      cases: [],
    }
    addEndpoint(newEndpoint)
  }

  return (
    <div className="flex flex-col flex-1">
      <div className="px-4 py-3 shrink-0">
        <div className="font-mono text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
          Endpoints
        </div>
        <button
          onClick={handleAdd}
          className="w-full px-3 py-2 rounded border text-sm font-medium cursor-pointer transition-colors hover:opacity-80"
          style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
        >
          Add
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {endpoints.length === 0 ? (
          <div className="text-sm text-center py-8" style={{ color: 'var(--muted)' }}>
            No endpoints yet
          </div>
        ) : (
          endpoints.map((ep) => {
            const selected = ep.id === selectedEndpointId
            return (
              <button
                key={ep.id}
                onClick={() => selectEndpoint(ep.id)}
                className="w-full text-left rounded-lg mb-1 px-3 py-2 transition-colors cursor-pointer"
                style={{
                  background: selected ? 'var(--surface)' : 'transparent',
                  borderLeft: selected ? '2px solid var(--accent)' : '2px solid transparent',
                }}
                onMouseEnter={(e) => {
                  if (!selected) e.currentTarget.style.background = 'var(--surface)'
                }}
                onMouseLeave={(e) => {
                  if (!selected) e.currentTarget.style.background = 'transparent'
                }}
              >
                <div className="flex items-center min-w-0">
                  <MethodBadge method={ep.method} />
                  <span className="font-mono text-xs truncate ml-2" style={{ color: 'var(--text)' }}>
                    {ep.path}
                  </span>
                </div>
                {ep.description && (
                  <div className="text-[11px] truncate mt-0.5 ml-0.5" style={{ color: 'var(--muted)' }}>
                    {ep.description}
                  </div>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
