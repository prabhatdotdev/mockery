import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Auth, AuthToken } from '../lib/api'

export default function AuthConfig() {
  const auth = useStore((s) => s.config?.auth)
  const setAuth = useStore((s) => s.setAuth)

  const [local, setLocal] = useState<Auth | null>(null)

  useEffect(() => {
    if (auth) setLocal(auth)
  }, [auth])

  const handleChange = (next: Auth) => {
    setLocal(next)
    setAuth(next)
  }

  const updateToken = (index: number, token: AuthToken) => {
    if (!local) return
    const tokens = local.tokens.map((t, i) => (i === index ? token : t))
    handleChange({ ...local, tokens })
  }

  const removeToken = (index: number) => {
    if (!local) return
    const tokens = local.tokens.filter((_, i) => i !== index)
    handleChange({ ...local, tokens })
  }

  const addToken = () => {
    if (!local) return
    handleChange({ ...local, tokens: [...local.tokens, { label: '', value: '' }] })
  }

  if (!local) return null

  const disabled = !local.enabled

  return (
    <div className="mb-6">
      <div className="font-mono text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
        Auth
      </div>
      <div className="rounded-xl p-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="mb-4">
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>
            <input
              type="checkbox"
              checked={local.enabled}
              onChange={(e) => handleChange({ ...local, enabled: e.target.checked })}
              className="cursor-pointer"
            />
            Enabled
          </label>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Header</label>
            <input
              type="text"
              value={local.header}
              disabled={disabled}
              onChange={(e) => handleChange({ ...local, header: e.target.value })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => !disabled && (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>Scheme</label>
            <input
              type="text"
              value={local.scheme}
              disabled={disabled}
              onChange={(e) => handleChange({ ...local, scheme: e.target.value })}
              className="w-full rounded px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
              onFocus={(e) => !disabled && (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
        </div>

        <div className="mb-2">
          <div className="text-xs mb-2" style={{ color: 'var(--muted)' }}>Tokens</div>
          {local.tokens.map((token, i) => (
            <div key={i} className="flex items-center gap-2 mb-2">
              <input
                type="text"
                placeholder="Label"
                value={token.label}
                disabled={disabled}
                onChange={(e) => updateToken(i, { ...token, label: e.target.value })}
                className="flex-1 rounded px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                onFocus={(e) => !disabled && (e.currentTarget.style.borderColor = 'var(--accent)')}
                onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
              />
              <input
                type="text"
                placeholder="Value"
                value={token.value}
                disabled={disabled}
                onChange={(e) => updateToken(i, { ...token, value: e.target.value })}
                className="flex-1 rounded px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                onFocus={(e) => !disabled && (e.currentTarget.style.borderColor = 'var(--accent)')}
                onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
              />
              <button
                onClick={() => removeToken(i)}
                disabled={disabled}
                className="p-2 rounded border text-xs cursor-pointer transition-colors hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
              >
                <X size={14} />
              </button>
            </div>
          ))}
          <button
            onClick={addToken}
            disabled={disabled}
            className="mt-1 px-3 py-2 rounded border text-xs font-medium cursor-pointer transition-colors hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            Add Token
          </button>
        </div>
      </div>
    </div>
  )
}
