
export async function authRequest(path: string, data?: Record<string, string>) {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (data) {
    const response = await fetch('/api/auth/csrf', { headers, credentials: 'same-origin' })
    if (!response.ok) throw new Error('Unable to connect to sign-in. Please try again.')
    const csrf = await response.json()
    headers['X-CSRF-TOKEN'] = csrf.token
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch('/api/auth/' + path, {
    method: data ? 'POST' : 'GET', headers, credentials: 'same-origin',
    body: data ? JSON.stringify(data) : undefined,
  })
  if (response.status === 401 && (path === 'user' || path === 'logout')) return { user: null }
  if (!response.ok) {
    if (response.status === 401) throw new Error('The NT Login or password is incorrect.')
    if (response.status === 503) {
      const result = await response.json().catch(() => ({}))
      throw new Error(result.error || 'LDAP sign-in is temporarily unavailable.')
    }
    if (response.status === 422) {
      const result: { errors?: Record<string, string[]> } = await response.json()
      const message = Object.values(result.errors ?? {}).flat().find((value) => typeof value === 'string')
      throw new Error(message || 'Please check your NT Login and password.')
    }
    if (response.status === 429) throw new Error('Too many sign-in attempts. Please try again in a minute.')
    if (response.status === 419) throw new Error('Your session expired. Please try again.')
    throw new Error('Unable to connect to sign-in. Please try again later.')
  }
  return response.json()
}
