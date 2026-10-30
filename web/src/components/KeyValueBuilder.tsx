import { useId, useState } from 'react'
import { Plus, X } from 'lucide-react'

interface Props {
  label: string
  value: Record<string, string>
  onChange: (value: Record<string, string>) => void
  keyPlaceholder?: string
  valuePlaceholder?: string
  addLabel?: string
  emptyText?: string
}
interface Row { id: string; name: string; value: string }

export default function KeyValueBuilder({ label, value, onChange, keyPlaceholder = 'Name', valuePlaceholder = 'Value', addLabel = 'Add rule', emptyText }: Props) {
  const labelId = useId()
  const [rows, setRows] = useState<Row[]>(() => Object.entries(value).map(([name, val]) => ({ id: crypto.randomUUID(), name, value: val })))
  const [error, setError] = useState<{ message: string; rowIds: string[] } | null>(null)
  const publish = (next: Row[]) => {
    setRows(next)
    const named = next.filter((row) => row.name.trim() !== '')
    const duplicate = named.find((row, index) => named.findIndex((other) => other.name === row.name) !== index)
    if (duplicate) {
      const positions = next.flatMap((row, index) => row.name === duplicate.name ? [index + 1] : [])
      setError({ message: `${label}: ${JSON.stringify(duplicate.name)} is used in rows ${positions.join(', ')}. Rename a key or remove a duplicate row; each name must be unique.`, rowIds: next.filter((row) => row.name === duplicate.name).map((row) => row.id) })
      return
    }
    setError(null)
    onChange(Object.fromEntries(named.map((row) => [row.name, row.value])))
  }
  return (
    <div className="kv-builder" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field-label">{label}</span>
      {rows.length === 0 && emptyText && <p className="help-text">{emptyText}</p>}
      {rows.map((row, index) => (
        <div className="kv-row" key={row.id}>
          <input aria-label={`${label} name ${index + 1}`} aria-invalid={error?.rowIds.includes(row.id) || undefined} aria-describedby={error?.rowIds.includes(row.id) ? `${labelId}-error` : undefined} placeholder={keyPlaceholder} value={row.name} onChange={(e) => publish(rows.map((r) => r.id === row.id ? { ...r, name: e.target.value } : r))} />
          <input aria-label={`${label} value ${index + 1}`} placeholder={valuePlaceholder} value={row.value} onChange={(e) => publish(rows.map((r) => r.id === row.id ? { ...r, value: e.target.value } : r))} />
          <button className="icon-button" aria-label={`Remove ${label.toLowerCase()} row ${index + 1}`} onClick={() => publish(rows.filter((r) => r.id !== row.id))}><X size={17} /></button>
        </div>
      ))}
      {error && <p className="inline-error" id={`${labelId}-error`} role="alert">{error.message}</p>}
      <button className="btn-link" onClick={() => setRows([...rows, { id: crypto.randomUUID(), name: '', value: '' }])}><Plus size={16} />{addLabel}</button>
    </div>
  )
}
