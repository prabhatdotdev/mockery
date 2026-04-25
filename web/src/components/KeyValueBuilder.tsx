import { X } from 'lucide-react'

interface KeyValueBuilderProps {
  label: string
  value: Record<string, string>
  onChange: (v: Record<string, string>) => void
  keyPlaceholder?: string
  valuePlaceholder?: string
}

export default function KeyValueBuilder({
  label,
  value,
  onChange,
  keyPlaceholder = 'key',
  valuePlaceholder = 'value',
}: KeyValueBuilderProps) {
  const entries = Object.entries(value)

  const updateEntry = (oldKey: string, newKey: string, newValue: string) => {
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries(value)) {
      if (k === oldKey) {
        next[newKey] = newValue
      } else {
        next[k] = v
      }
    }
    onChange(next)
  }

  const removeEntry = (key: string) => {
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries(value)) {
      if (k !== key) next[k] = v
    }
    onChange(next)
  }

  const addEntry = () => {
    onChange({ ...value, '': '' })
  }

  const inputStyle: React.CSSProperties = {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    color: 'var(--text)',
  }

  return (
    <div className="mb-3">
      <div className="text-xs mb-1.5" style={{ color: 'var(--muted)' }}>
        {label}
      </div>
      {entries.map(([k, v], i) => (
        <div key={`${k}-${i}`} className="flex items-center gap-2 mb-2">
          <input
            type="text"
            placeholder={keyPlaceholder}
            value={k}
            onChange={(e) => updateEntry(k, e.target.value, v)}
            className="flex-1 rounded px-2.5 py-1.5 text-xs focus:outline-none"
            style={inputStyle}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
          />
          <input
            type="text"
            placeholder={valuePlaceholder}
            value={v}
            onChange={(e) => updateEntry(k, k, e.target.value)}
            className="flex-1 rounded px-2.5 py-1.5 text-xs focus:outline-none"
            style={inputStyle}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
          />
          <button
            onClick={() => removeEntry(k)}
            className="p-1.5 rounded border text-xs cursor-pointer transition-colors hover:opacity-80 shrink-0"
            style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      <button
        onClick={addEntry}
        className="px-2.5 py-1.5 rounded border text-[11px] font-medium cursor-pointer transition-colors hover:opacity-80"
        style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
      >
        + Add Row
      </button>
    </div>
  )
}
