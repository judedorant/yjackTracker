import LoginPage from '../features/auth/pages/LoginPage'
import { useAuth } from '../features/auth/hooks/useAuth'
import InventoryPage from '../features/yjacks/pages/InventoryPage'

export default function App() {
  const auth = useAuth()
  if (auth.user) {
    return <InventoryPage user={auth.user} onLogout={auth.handleLogout} busy={auth.busy}
      notice={auth.notice} onExpired={auth.handleExpired} />
  }
  return <LoginPage onSignedIn={auth.setUser} checkingSession={auth.checkingSession}
    notice={auth.notice} setNotice={auth.setNotice} />
}
