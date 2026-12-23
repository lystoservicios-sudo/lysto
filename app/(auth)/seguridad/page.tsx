import { LogoutForm } from '@/components/auth/session-history'
import { notFound, redirect } from 'next/navigation'
import { AuthFrame } from '@/components/auth/auth-frame'
import { requireSecuritySession } from '@/lib/auth/session'
import { safeLocalRedirectPath } from '@/lib/auth/session-routing'
import { ApiError } from '@/lib/http/api-error'
import { SecurityForm } from './security-form'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Verificación de seguridad | Lysto',
  robots: { index: false, follow: false }
}

export default async function SecurityPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const session = await requireSecuritySession().catch((error) => {
    if (error instanceof ApiError && error.status === 401) redirect(typeof next === 'string' && /^\/app(?:\/|$)/.test(next) ? '/login' : '/equipo/login')
    if (error instanceof ApiError && error.status === 403) notFound()
    throw error
  })
  const { data, error } = await session.client.auth.mfa.listFactors()
  const destination = safeLocalRedirectPath(next, session.role)
  return (
    <AuthFrame variant={session.role === 'customer' ? 'customer' : 'staff'} title="Verificación de seguridad"
      description="Usá tu autenticador para proteger el acceso a tu cuenta.">
      {error || !data ? (
        <p role="alert" className="mt-6">
          No pudimos consultar tus autenticadores. Recargá la página para volver a intentar.
        </p>
      ) : (
        <SecurityForm
          factors={data.totp
            .filter((factor) => factor.status === 'verified')
            .map((factor) => ({ id: factor.id, name: factor.friendly_name || 'Autenticador' }))}
          assuranceLevel={session.assuranceLevel}
          destination={destination}
        />
      )}
      <LogoutForm className="auth-signout" />
    </AuthFrame>
  )
}
