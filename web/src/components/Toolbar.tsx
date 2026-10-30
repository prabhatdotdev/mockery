import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { exportYAML } from '../lib/api'
import { useStore } from '../store/useStore'

export default function Toolbar() {
  const importConfig = useStore((s) => s.importConfig)
  const saving = useStore((s) => s.saving)
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const handleExport = async () => {
    try {
      const text = await exportYAML()
      const url = URL.createObjectURL(new Blob([text], { type: 'text/yaml' }))
      const link = document.createElement('a')
      link.href = url; link.download = 'mockery.yaml'; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setMessage('Configuration exported.')
    } catch { setMessage('Export failed. Please try again.') }
  }
  return (
    <div className="sidebar-tools">
      <button onClick={() => fileInput.current?.click()} disabled={saving > 0}><Upload size={20} />Import YAML</button>
      <button onClick={handleExport} disabled={saving > 0}><Download size={20} />Export YAML</button>
      <input ref={fileInput} type="file" accept=".yaml,.yml" hidden aria-label="Import YAML file" onChange={async (event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        try {
          const ok = await importConfig(await file.text())
          setMessage(ok ? 'Configuration imported.' : 'Import failed. Check the configuration.')
        } catch { setMessage('Could not read the selected file.') }
      }} />
      {message && <p className="toolbar-message" role="status">{message}</p>}
    </div>
  )
}
