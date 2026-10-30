import { useStore } from '../store/useStore'

export default function ServerConfig() {
  const server = useStore((s) => s.config?.server)
  const setServer = useStore((s) => s.setServer)
  if (!server) return null
  return (
    <div className="settings-page">
      <div className="page-heading"><h1>Server settings</h1><p>Configure where your mock API runs and how it responds to requests.</p></div>
      <section className="settings-section"><h2>Connection</h2>
        <div className="settings-grid">
          <label className="field"><span>Port</span><input type="number" min={1} max={65535} defaultValue={server.port} onBlur={(e) => {
            if (e.currentTarget.reportValidity() && e.target.value) setServer({ ...useStore.getState().config!.server, port: Number(e.target.value) })
          }} /><small className="help-text">The port your frontend will send requests to.</small></label>
          <label className="field"><span>API prefix</span><input className="mono" value={server.prefix} placeholder="/api" onChange={(e) => setServer({ ...server, prefix: e.target.value })} /><small className="help-text">Prepended to every endpoint path.</small></label>
        </div>
      </section>
      <section className="settings-section"><h2>Cross-origin requests</h2>
        <div className="settings-grid">
          <label className="checkbox-label full-width"><input type="checkbox" checked={server.cors.enabled} onChange={(e) => setServer({ ...server, cors: { ...server.cors, enabled: e.target.checked } })} />Enable CORS</label>
          <label className="field full-width"><span>Allowed origins</span><input defaultValue={(server.cors.origins ?? []).join(', ')} placeholder="http://localhost:3000, http://localhost:5173" onBlur={(e) => {
            const current = useStore.getState().config!.server
            setServer({ ...current, cors: { ...current.cors, origins: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } })
          }} /><small className="help-text">Separate origins with commas. Use * to allow any origin.</small></label>
        </div>
      </section>
      <section className="settings-section"><h2>Default response latency</h2>
        <div className="settings-grid">
          <label className="field"><span>Minimum (ms)</span><input type="number" min={0} defaultValue={server.latency.min} onBlur={(e) => {
            if (!e.currentTarget.reportValidity() || !e.target.value) return
            const current = useStore.getState().config!.server
            const min = Number(e.target.value)
            setServer({ ...current, latency: { min, max: Math.max(min, current.latency.max) } })
          }} /></label>
          <label className="field"><span>Maximum (ms)</span><input type="number" min={server.latency.min} defaultValue={server.latency.max} key={server.latency.min} onBlur={(e) => {
            if (!e.currentTarget.reportValidity() || !e.target.value) return
            const current = useStore.getState().config!.server
            setServer({ ...current, latency: { ...current.latency, max: Number(e.target.value) } })
          }} /></label>
          <p className="help-text full-width">A random delay within this range is applied to each response. Individual cases can override it.</p>
        </div>
      </section>
    </div>
  )
}
