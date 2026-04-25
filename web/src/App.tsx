import { useEffect } from 'react'
import { useStore } from './store/useStore'
import Layout from './components/Layout'

function App() {
  const { fetchConfig } = useStore()

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  return <Layout />
}

export default App
