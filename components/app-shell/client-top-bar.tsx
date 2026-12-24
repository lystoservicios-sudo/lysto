import Image from 'next/image'
import Link from 'next/link'
import { SlidersHorizontal, CircleUserRound } from 'lucide-react'

import type { AccountIdentity } from '@/lib/auth/account-identity'

function initials(name?: string) {
  return name?.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

export function ClientTopBar({ identity }: { identity?: AccountIdentity }) {
  const avatarInitials = initials(identity?.name)

  return (
    <header
      className="client-masthead"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <Link href="/app" aria-label="Lysto, inicio" className="inline-flex min-h-12 items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
        <Image src="/images/brand/lysto-logo.svg" alt="" width={1360} height={310} className="h-auto w-28" />
      </Link>

      <div className="flex items-center gap-1">
        <Link href="/app/preferencias" aria-label="Notificaciones y preferencias" className="grid h-12 w-12 place-items-center rounded-xl text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
          <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
        </Link>
        <Link href="/app/mas" aria-label="Abrir Cuenta" className="grid h-12 w-12 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
          {avatarInitials ? <span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">{avatarInitials}</span> : <CircleUserRound aria-hidden="true" className="h-6 w-6" />}
        </Link>
      </div>
    </header>
  )
}
