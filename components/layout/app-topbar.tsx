'use client'

import Image from 'next/image'
import { LogOut, Menu, PanelLeft } from 'lucide-react'
import { LogoutForm } from '@/components/auth/session-history'

import { appRoleLabels, type AppRole } from './app-navigation-config'
import { useAppShell } from './app-shell-provider'
import type { AccountIdentity } from '@/lib/auth/account-identity'

export function AppTopbar({ role, identity }: { role: AppRole; identity?: AccountIdentity }) {
  const {
    desktopOpen,
    isMobile,
    mobileOpen,
    toggleSidebar,
    triggerRef
  } = useAppShell()

  const triggerLabel = isMobile
    ? mobileOpen ? 'Cerrar navegación' : 'Abrir navegación'
    : desktopOpen ? 'Contraer navegación' : 'Expandir navegación'

  return (
    <header className="lysto-topbar">
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        aria-controls={isMobile ? 'mobile-app-navigation' : undefined}
        aria-expanded={isMobile ? mobileOpen : desktopOpen}
        title={`${triggerLabel} (Ctrl+B)`}
        onClick={toggleSidebar}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        {isMobile ? <Menu aria-hidden="true" size={23} /> : <PanelLeft aria-hidden="true" size={20} />}
      </button>

      <Image src="/images/brand/lysto-mark.svg" alt="" width={32} height={32} className="lysto-work-mark" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-slate-950">{appRoleLabels[role]}</p>
        <p className="truncate text-xs font-medium text-slate-500" title={identity?.email}>{identity?.name ?? 'Centro de servicio Lysto'}</p>
      </div>

      {identity && <LogoutForm className="lysto-logout" buttonClassName="lysto-logout-button">
        <LogOut size={18} aria-hidden="true" /><span>Cerrar sesión</span>
      </LogoutForm>}
    </header>
  )
}
