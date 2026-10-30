import { create } from 'zustand'
import type { Config, Server, Auth, Endpoint, ServerStatus } from '../lib/api'
import * as api from '../lib/api'
import { createExampleEndpoints } from '../lib/endpointTemplates'

export type View = 'endpoints' | 'server' | 'auth' | 'logs'
interface StoreState {
  config: Config | null
  status: ServerStatus | null
  selectedEndpointId: string | null
  view: View
  loading: boolean
  busy: boolean
  saving: number
  revision: number
  error: string | null
  saveErrors: Record<string, string>
  saveRetries: Record<string, () => Promise<unknown>>
  retrySaves: () => Promise<void>
  fetchConfig: () => Promise<void>
  setServer: (data: Server) => Promise<void>
  setAuth: (data: Auth) => Promise<void>
  addEndpoint: (data: Endpoint) => Promise<void>
  loadExampleProject: () => Promise<void>
  editEndpoint: (id: string, data: Endpoint) => Promise<void>
  removeEndpoint: (id: string) => Promise<void>
  selectEndpoint: (id: string) => void
  setView: (view: View) => void
  clearError: () => void
  startMockServer: () => Promise<void>
  stopMockServer: () => Promise<void>
  restartMockServer: () => Promise<void>
  refreshStatus: () => Promise<void>
  importConfig: (yamlText: string) => Promise<boolean>
}

// Keep writes in typing order; earlier acknowledgements never replace newer drafts.
let saveQueue = Promise.resolve()
const markPending = (status: ServerStatus | null) => status?.running ? { ...status, pendingChanges: true } : status
function enqueueSave(operation: () => Promise<unknown>, key: string): Promise<boolean> {
  useStore.setState((s) => ({ saving: s.saving + 1 }))
  const result = saveQueue.then(operation).then(
    () => {
      useStore.setState((s) => {
        const saveErrors = { ...s.saveErrors }
        const saveRetries = { ...s.saveRetries }
        const previousError = saveErrors[key]
        delete saveErrors[key]
        delete saveRetries[key]
        const resolved = s.error === previousError || s.error?.includes('Configuration has unsaved changes.')
        return { saveErrors, saveRetries, ...(resolved ? { error: Object.values(saveErrors)[0] ?? null } : {}) }
      })
      return true
    },
    (error: unknown) => {
      const message = `Could not save changes. ${error instanceof Error ? error.message : String(error)}`
      useStore.setState((s) => ({ error: message, saveErrors: { ...s.saveErrors, [key]: message }, saveRetries: { ...s.saveRetries, [key]: operation } }))
      return false
    },
  ).finally(() => useStore.setState((s) => ({ saving: s.saving - 1 })))
  saveQueue = result.then(() => undefined)
  return result
}

async function awaitSavedConfig() {
  await saveQueue
  while (useStore.getState().saving > 0) await saveQueue
  const errors = Object.values(useStore.getState().saveErrors)
  if (errors.length > 0) throw new Error(`Configuration has unsaved changes. ${errors[0]}`)
}

export const useStore = create<StoreState>((set, get) => ({
  config: null, status: null, selectedEndpointId: null, view: 'endpoints',
  loading: false, busy: false, saving: 0, revision: 0, error: null, saveErrors: {}, saveRetries: {},
  async retrySaves() {
    if (get().saving > 0) return
    await Promise.all(Object.entries(get().saveRetries).map(([key, operation]) => enqueueSave(operation, key)))
  },
  async fetchConfig() {
    if (get().loading) return
    set({ loading: true, error: null })
    try {
      const [config, status] = await Promise.all([api.getConfig(), api.getStatus()])
      set({ config, status, selectedEndpointId: config.endpoints?.[0]?.id ?? null, saveErrors: {}, saveRetries: {} })
    } catch (error) {
      set({ error: `Could not load configuration. ${error instanceof Error ? error.message : String(error)}` })
    } finally { set({ loading: false }) }
  },
  async setServer(data) {
    set((s) => ({ config: s.config ? { ...s.config, server: data } : null, status: markPending(s.status) }))
    await enqueueSave(() => api.updateServer(data), 'server')
  },
  async setAuth(data) {
    set((s) => ({ config: s.config ? { ...s.config, auth: data } : null, status: markPending(s.status) }))
    await enqueueSave(() => api.updateAuth(data), 'auth')
  },
  async addEndpoint(data) {
    await enqueueSave(async () => {
      await api.createEndpoint(data)
      set((s) => ({
        config: s.config ? { ...s.config, endpoints: [...(s.config.endpoints ?? []), data] } : null,
        selectedEndpointId: data.id, view: 'endpoints',
        status: markPending(s.status),
      }))
    }, `endpoint:${data.id}`)
  },
  async loadExampleProject() {
    const { config, saving, busy, saveErrors } = get()
    if (!config || config.endpoints?.length || saving > 0 || busy || Object.keys(saveErrors).length > 0) return
    const endpoints = createExampleEndpoints()
    await Promise.all(endpoints.map((endpoint) => get().addEndpoint(endpoint)))
    if (get().config?.endpoints.some((endpoint) => endpoint.id === endpoints[0].id)) get().selectEndpoint(endpoints[0].id)
  },
  async editEndpoint(id, data) {
    set((s) => ({ config: s.config ? { ...s.config, endpoints: s.config.endpoints.map((ep) => ep.id === id ? data : ep) } : null, status: markPending(s.status) }))
    await enqueueSave(() => api.updateEndpoint(id, data), `endpoint:${id}`)
  },
  async removeEndpoint(id) {
    await enqueueSave(async () => {
      await api.deleteEndpoint(id)
      set((s) => {
        const endpoints = s.config?.endpoints.filter((ep) => ep.id !== id) ?? []
        return {
          config: s.config ? { ...s.config, endpoints } : null,
          selectedEndpointId: s.selectedEndpointId === id ? endpoints[0]?.id ?? null : s.selectedEndpointId,
          status: markPending(s.status),
        }
      })
    }, `endpoint:${id}`)
  },
  selectEndpoint(id) { set({ selectedEndpointId: id, view: 'endpoints' }) },
  setView(view) { set({ view }) },
  clearError() { set({ error: null }) },
  async refreshStatus() {
    if (get().busy || get().saving > 0) return
    const previous = get().status
    try {
      const status = await api.getStatus()
      if (get().status === previous && !get().busy && get().saving === 0) {
        set({ status: status.running && Object.keys(get().saveErrors).length > 0 ? markPending(status) : status, ...(status.error ? { error: `Server stopped: ${status.error}` } : {}) })
      }
    } catch { /* A transient polling failure must not discard a known server state. */ }
  },
  async startMockServer() {
    if (get().busy) return
    set({ busy: true })
    try {
      await awaitSavedConfig()
      await api.startServer()
      set({ status: await api.getStatus(), error: null })
    } catch (error) {
      set({ error: `Could not start server. ${error instanceof Error ? error.message : String(error)}` })
    } finally { set({ busy: false }) }
  },
  async stopMockServer() {
    if (get().busy) return
    set({ busy: true })
    try {
      await api.stopServer()
      set({ status: await api.getStatus(), error: Object.values(get().saveErrors)[0] ?? null })
    } catch (error) {
      set({ error: `Could not stop server. ${error instanceof Error ? error.message : String(error)}` })
    } finally { set({ busy: false }) }
  },
  async restartMockServer() {
    if (get().busy) return
    set({ busy: true })
    try {
      await awaitSavedConfig()
      await api.stopServer()
      set({ status: await api.getStatus() })
      await api.startServer()
      set({ status: await api.getStatus(), error: null })
    } catch (error) {
      set({ error: `Could not restart server. ${error instanceof Error ? error.message : String(error)}` })
    } finally { set({ busy: false }) }
  },
  async importConfig(yamlText) {
    return enqueueSave(async () => {
      const config = await api.importYAML(yamlText)
      set((s) => ({ config, selectedEndpointId: config.endpoints?.[0]?.id ?? null, view: 'endpoints', error: null, saveErrors: {}, saveRetries: {}, revision: s.revision + 1, status: markPending(s.status) }))
    }, 'import')
  },
}))
