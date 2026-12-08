import { useCallback, useEffect, useState } from 'react'
import { authRequest } from '../api'
import type { AuthUser } from '../types'

export function useAuth() {
  const [notice, setNotice] = useState('')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const handleExpired = useCallback(() => {
    setUser(null)
    setNotice('Your session expired. Please sign in again.')
  }, [])

  useEffect(() => {
    let active = true
    authRequest('user').then((result) => { if (active) setUser(result.user) })
      .catch(() => { if (active) setNotice('Unable to connect to sign-in. Make sure the backend is running.') })
      .finally(() => { if (active) setCheckingSession(false) })
    return () => { active = false }
  }, [])

  async function handleLogout() {
    setBusy(true)
    setNotice('')
    try {
      await authRequest('logout', {})
      setUser(null)
      setNotice('You have been signed out.')
    } catch {
      setNotice('Unable to sign out. Please try again.')
    } finally { setBusy(false) }
  }

  return { user, setUser, busy, notice, setNotice, checkingSession, handleExpired, handleLogout }
}
