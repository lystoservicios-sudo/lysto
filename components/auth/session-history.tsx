'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { requiredRoleForPath } from '@/lib/auth/session-routing'

const logoutKey = 'lysto:logout'
let logoutChannel: BroadcastChannel | undefined

function lastLogout() {
  try { return localStorage.getItem(logoutKey) } catch { return null }
}

function isPrivateScreen() {
  const path = window.location.pathname
  return requiredRoleForPath(path) !== null ||
    ['/seguridad', '/completar-cuenta', '/completar-perfil', '/restablecer', '/actualizar-contrasena'].includes(path)
}

// A history snapshot can include the entire DOM and the in-memory Next router.
// Hide it before suspension and let the server check access before displaying it again.
export function SessionHistory() {
  useEffect(() => {
    const previous = lastLogout()
    let reloading = false
    function hide(event: PageTransitionEvent) {
      if (event.persisted && isPrivateScreen()) document.body.hidden = true
    }
    function revalidate() {
      if (reloading || (!isPrivateScreen() && !document.body.hidden)) return
      reloading = true
      document.body.hidden = true
      window.location.reload()
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) revalidate()
    }
    function otherTab(event: StorageEvent) {
      if (event.key === logoutKey && event.newValue) revalidate()
    }
    function resume() {
      if (document.visibilityState !== 'hidden' && lastLogout() !== previous) revalidate()
    }
    // WebKit can share localStorage without dispatching its storage event.
    try {
      logoutChannel = new BroadcastChannel(logoutKey)
      logoutChannel.addEventListener('message', event => {
        if (event.data === 'logout') revalidate()
      })
    } catch { /* The storage listener and focus checks work independently. */ }
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    window.addEventListener('storage', otherTab)
    return () => {
      logoutChannel?.close()
      logoutChannel = undefined
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('storage', otherTab)
    }
  }, [])
  return null
}

export function LogoutForm({ children = 'Cerrar sesión', className, buttonClassName }: {
  children?: ReactNode
  className?: string
  buttonClassName?: string
}) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  async function logout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'busy') return
    setState('busy')
    try {
      const response = await fetch('/auth/logout', {
        method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' }
      })
      if (!response.ok) throw new Error('logout_failed')
      const { redirectTo } = await response.json()
      if (redirectTo !== '/login?logout=success' && redirectTo !== '/equipo/login?logout=success')
        throw new Error('logout_destination')
      try { localStorage.setItem(logoutKey, String(Date.now())) } catch { /* Storage may be disabled. */ }
      logoutChannel?.postMessage('logout')
      // Discard the router cache and replace the current private history entry.
      window.location.replace(redirectTo)
    } catch {
      setState('failed')
    }
  }
  return <form action="/auth/logout" method="post" className={className} onSubmit={logout}>
    <button type="submit" className={buttonClassName} disabled={state === 'busy'}>
      {state === 'busy' ? 'Cerrando sesión…' : children}
    </button>
    {state === 'failed' && <p role="alert" className="text-sm text-red-700">No pudimos cerrar la sesión. Volvé a intentarlo.</p>}
  </form>
}
