import { Plus, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { AuthToken } from '../lib/api'

export default function AuthConfig() {
  const auth = useStore((s) => s.config?.auth)
  const setAuth = useStore((s) => s.setAuth)
  if (!auth) return null
  const tokens = auth.tokens ?? []
  const updateToken = (index: number, token: AuthToken) => setAuth({ ...auth, tokens: tokens.map((t, i) => i === index ? token : t) })
  return (
    <div className="settings-page">
      <div className="page-heading"><h1>Authentication</h1><p>Define tokens to use in your endpoint matching rules.</p></div>
      <section className="settings-section">
        <label className="checkbox-label"><input type="checkbox" checked={auth.enabled} onChange={(e) => setAuth({ ...auth, enabled: e.target.checked })} />Enable token matching</label>
        <p className="help-text mt-3">When disabled, token rules are ignored. Query, header, and body rules still apply.</p>
      </section>
      <section className="settings-section"><h2>Request header</h2>
        <div className="settings-grid">
          <label className="field"><span>Header name</span><input value={auth.header} disabled={!auth.enabled} placeholder="Authorization" onChange={(e) => setAuth({ ...auth, header: e.target.value })} /></label>
          <label className="field"><span>Scheme</span><input value={auth.scheme} disabled={!auth.enabled} placeholder="Bearer" onChange={(e) => setAuth({ ...auth, scheme: e.target.value })} /></label>
        </div>
      </section>
      <section className="settings-section"><h2>Tokens</h2>
        {tokens.length === 0 && <p className="help-text">Add a token, then select its label in a case’s Match rules tab.</p>}
        {tokens.map((token, index) => <div className="token-row" key={index}>
          <label className="field"><span>Label</span><input aria-label={`Token label ${index + 1}`} value={token.label} disabled={!auth.enabled} placeholder="admin" onChange={(e) => updateToken(index, { ...token, label: e.target.value })} /></label>
          <label className="field token-value"><span>Token value</span><input aria-label={`Token value ${index + 1}`} type="password" autoComplete="off" value={token.value} disabled={!auth.enabled} placeholder="Enter a token" onChange={(e) => updateToken(index, { ...token, value: e.target.value })} /></label>
          <button className="icon-button" aria-label={`Remove token ${index + 1}`} disabled={!auth.enabled} onClick={() => setAuth({ ...auth, tokens: tokens.filter((_, i) => i !== index) })}><X size={18} /></button>
        </div>)}
        <button className="btn-link" disabled={!auth.enabled} onClick={() => setAuth({ ...auth, tokens: [...tokens, { label: '', value: '' }] })}><Plus size={17} />Add token</button>
      </section>
    </div>
  )
}
