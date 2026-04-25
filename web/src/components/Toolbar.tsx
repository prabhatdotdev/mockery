import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { exportYAML } from '../lib/api'
import { useStore } from '../store/useStore'

export default function Toolbar() {
  const importConfig = useStore((s) => s.importConfig)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle')

  const handleExport = async () => {
    try {
      const text = await exportYAML()
      const blob = new Blob([text], { type: 'text/yaml' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'mockery.yaml'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      // silently ignore
    }
  }

  const handleImportClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    try {
      const text = await file.text()
      await importConfig(text)
      setImportStatus('success')
      setTimeout(() => setImportStatus('idle'), 1500)
    } catch {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 1500)
    }
  }

  const importBorderColor = importStatus === 'success' ? 'var(--accent)' : importStatus === 'error' ? 'var(--danger)' : 'var(--border)'
  const importTextColor = importStatus === 'success' ? 'var(--accent)' : importStatus === 'error' ? 'var(--danger)' : 'var(--muted)'

  return (
    <div className="px-4 py-2 shrink-0">
      <button
        onClick={handleExport}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-xs font-mono cursor-pointer transition-colors hover:opacity-80 mb-1"
        style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
      >
        <Download size={12} />
        Export YAML
      </button>
      <button
        onClick={handleImportClick}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-xs font-mono cursor-pointer transition-colors hover:opacity-80"
        style={{ borderColor: importBorderColor, color: importTextColor }}
      >
        <Upload size={12} />
        {importStatus === 'success' ? 'Imported' : importStatus === 'error' ? 'Failed' : 'Import YAML'}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".yaml,.yml"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  )
}
