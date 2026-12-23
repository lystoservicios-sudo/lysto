import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import RootLayout from '@/app/layout'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.hidden = false
})

function mount(pathname: string) {
  const reload = vi.fn()
  const browser = Object.assign(new EventTarget(), { location: { pathname, reload } })
  vi.stubGlobal('window', new Proxy(window, {
    get(target, key) {
      if (key === 'location') return browser.location
      if (key === 'addEventListener' || key === 'removeEventListener') return browser[key].bind(browser)
      return Reflect.get(target, key)
    }
  }))
  render(<>{RootLayout({ children: <main>Contenido</main> }).props.children.props.children}</>)
  return { browser, reload }
}

it.each(['/app/mas', '/pro/trabajos', '/admin/clientes', '/seguridad', '/completar-perfil'])(
  'hides the saved private document and requires a fresh server check on history restore at %s', pathname => {
    const { browser, reload } = mount(pathname)
    browser.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    expect(reload).not.toHaveBeenCalled()
    browser.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    expect(document.body.hidden).toBe(true)
    browser.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(reload).toHaveBeenCalledOnce()
  }
)

it('invalidates other private tabs after logout but ignores unrelated local storage updates', () => {
  const { browser, reload } = mount('/admin/dashboard')
  browser.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }))
  expect(reload).not.toHaveBeenCalled()
  browser.dispatchEvent(new StorageEvent('storage', { key: 'lysto:logout', newValue: '1' }))
  expect(document.body.hidden).toBe(true)
  expect(reload).toHaveBeenCalledOnce()
})

it('leaves the public site alone on a history restore', () => {
  const { browser, reload } = mount('/contacto')
  browser.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
  browser.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  expect(document.body.hidden).toBe(false)
  expect(reload).not.toHaveBeenCalled()
})

it('rechecks a tab that missed the storage event while suspended', () => {
  const { browser, reload } = mount('/app')
  browser.dispatchEvent(new Event('focus'))
  expect(reload).not.toHaveBeenCalled()
  localStorage.setItem('lysto:logout', '2')
  browser.dispatchEvent(new Event('focus'))
  expect(reload).toHaveBeenCalledOnce()
  localStorage.removeItem('lysto:logout')
})

it('listens for a second tab through BroadcastChannel even when there is no storage event', () => {
  const channel = Object.assign(new EventTarget(), { close: vi.fn() })
  vi.stubGlobal('BroadcastChannel', class { constructor() { return channel } })
  const { reload } = mount('/pro/agenda')
  channel.dispatchEvent(new MessageEvent('message', { data: 'logout' }))
  expect(reload).toHaveBeenCalledOnce()
  cleanup()
  expect(channel.close).toHaveBeenCalledOnce()
})
