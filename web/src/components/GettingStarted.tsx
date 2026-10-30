import { FileCode2, Plus } from 'lucide-react'
import { useStore } from '../store/useStore'
import { createBlankEndpoint } from '../lib/endpointTemplates'

export default function GettingStarted() {
  const config = useStore((s) => s.config)
  const saving = useStore((s) => s.saving > 0)
  const busy = useStore((s) => s.busy)
  const unsaved = useStore((s) => Object.keys(s.saveErrors).length > 0)
  const loadExample = useStore((s) => s.loadExampleProject)
  const add = useStore((s) => s.addEndpoint)
  const select = useStore((s) => s.selectEndpoint)
  const fetchConfig = useStore((s) => s.fetchConfig)

  if (!config) return <div className="empty-state"><h1>Load your workspace</h1><p>Your configuration could not be loaded. Try again to get started.</p><button className="btn" onClick={fetchConfig}>Retry loading</button></div>
  if (config.endpoints?.length > 0) return <div className="empty-state"><h1>Select an endpoint</h1><p>Choose an endpoint in the sidebar to edit its responses and copy a request.</p><button className="btn" onClick={() => select(config.endpoints[0].id)}>Open first endpoint</button></div>

  return (
    <section className="getting-started" aria-labelledby="welcome-heading">
      <span className="welcome-icon"><FileCode2 size={26} aria-hidden="true" /></span>
      <h1 id="welcome-heading">Your first mock response starts here</h1>
      <p className="welcome-intro">Try a working example, then make it your own. No backend code needed.</p>
      <div className="welcome-actions">
        <button className="btn btn-primary" disabled={saving || busy || unsaved} onClick={loadExample}><FileCode2 size={17} aria-hidden="true" />Load example project</button>
        <button className="btn" disabled={saving || busy || unsaved} onClick={() => add(createBlankEndpoint())}><Plus size={17} aria-hidden="true" />Create an endpoint</button>
      </div>
      <p className="help-text">Already have a configuration? Use Import YAML in the sidebar.</p>
      <ol className="first-run-steps">
        <li><strong>Load the example project</strong><p>A small Tasks API: GET /tasks returns 200, and POST /tasks returns 201. Both include JSON responses and need no token.</p></li>
        <li><strong>Start your mock server</strong><p>Once the example is saved, choose Start server. Your existing port and API prefix are used.</p></li>
        <li><strong>Copy a request and try it</strong><p>Run the cURL request in your terminal, then open Request logs to see your first response.</p></li>
      </ol>
    </section>
  )
}
