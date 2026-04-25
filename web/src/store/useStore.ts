import { create } from 'zustand'
import type { Config, Server, Auth, Endpoint } from '../lib/api'
import {
  getConfig,
  getStatus,
  updateServer as apiUpdateServer,
  updateAuth as apiUpdateAuth,
  createEndpoint as apiCreateEndpoint,
  updateEndpoint as apiUpdateEndpoint,
  deleteEndpoint as apiDeleteEndpoint,
  startServer as apiStartServer,
  stopServer as apiStopServer,
  importYAML,
} from '../lib/api'

interface StoreState {
  config: Config | null
  status: { running: boolean; port: number } | null
  selectedEndpointId: string | null
  loading: boolean
  error: string | null

  fetchConfig: () => Promise<void>
  setServer: (data: Server) => Promise<void>
  setAuth: (data: Auth) => Promise<void>
  addEndpoint: (data: Endpoint) => Promise<void>
  editEndpoint: (id: string, data: Endpoint) => Promise<void>
  removeEndpoint: (id: string) => Promise<void>
  selectEndpoint: (id: string | null) => void
  startMockServer: () => Promise<void>
  stopMockServer: () => Promise<void>
  importConfig: (yamlText: string) => Promise<void>
}

export const useStore = create<StoreState>((set) => ({
  config: null,
  status: null,
  selectedEndpointId: null,
  loading: false,
  error: null,

  async fetchConfig() {
    set({ loading: true, error: null })
    try {
      const [config, status] = await Promise.all([getConfig(), getStatus()])
      set({ config, status, loading: false })
    } catch (err: any) {
      set({ error: err.message || String(err), loading: false })
    }
  },

  async setServer(data) {
    await apiUpdateServer(data)
    set((state) => ({
      config: state.config ? { ...state.config, server: data } : null,
    }))
  },

  async setAuth(data) {
    await apiUpdateAuth(data)
    set((state) => ({
      config: state.config ? { ...state.config, auth: data } : null,
    }))
  },

  async addEndpoint(data) {
    await apiCreateEndpoint(data)
    set((state) => ({
      config: state.config
        ? { ...state.config, endpoints: [...state.config.endpoints, data] }
        : null,
      selectedEndpointId: data.id,
    }))
  },

  async editEndpoint(id, data) {
    await apiUpdateEndpoint(id, data)
    set((state) => ({
      config: state.config
        ? {
            ...state.config,
            endpoints: state.config.endpoints.map((ep) =>
              ep.id === id ? data : ep
            ),
          }
        : null,
    }))
  },

  async removeEndpoint(id) {
    await apiDeleteEndpoint(id)
    set((state) => ({
      config: state.config
        ? {
            ...state.config,
            endpoints: state.config.endpoints.filter((ep) => ep.id !== id),
          }
        : null,
      selectedEndpointId:
        state.selectedEndpointId === id ? null : state.selectedEndpointId,
    }))
  },

  selectEndpoint(id) {
    set({ selectedEndpointId: id })
  },

  async startMockServer() {
    await apiStartServer()
    const status = await getStatus()
    set({ status })
  },

  async stopMockServer() {
    await apiStopServer()
    const status = await getStatus()
    set({ status })
  },

  async importConfig(yamlText) {
    const config = await importYAML(yamlText)
    set({ config, selectedEndpointId: null })
  },
}))
