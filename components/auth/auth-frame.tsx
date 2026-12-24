import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import './auth.css'

export function AuthFrame({ eyebrow, title, description, children, variant = 'customer' }: { eyebrow?: string; title: string; description: string; children: ReactNode; variant?: 'customer' | 'staff' }) {
  const staff = variant === 'staff'
  return <div className="auth-customer" data-staff={staff || undefined}>
    <a className="auth-skip-link" href="#auth-content">Saltar al formulario</a>
    <header className="auth-masthead">
      <div className="auth-masthead-inner">
        <div className="auth-identity">
          <Link href={staff ? '/equipo/login' : '/'} className="auth-brand" aria-label={staff ? 'Lysto, acceso del equipo' : 'Lysto, volver al inicio'}>
            <Image src="/images/brand/lysto-logo.svg" alt="" width={1360} height={310} />
          </Link>
          <p>{staff ? 'Acceso del equipo' : 'Tu hogar, conectado.'}</p>
        </div>
        <Image className="auth-room" src="/images/room-architecture.webp" alt="" width={1000} height={1000} priority sizes="(min-width: 880px) min(36vw, 440px), 200px" />
      </div>
    </header>
    <main id="auth-content" className="auth-panel" tabIndex={-1}>
      {eyebrow && <p className="auth-context">{eyebrow}</p>}
      <h1>{title}</h1>
      {description && <p className="auth-intro">{description}</p>}
      {children}
    </main>
  </div>
}
