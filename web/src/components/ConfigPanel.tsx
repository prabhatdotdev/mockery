import ServerConfig from './ServerConfig'
import AuthConfig from './AuthConfig'

export default function ConfigPanel() {
  return (
    <div className="max-w-2xl mx-auto py-6">
      <ServerConfig />
      <AuthConfig />
    </div>
  )
}
