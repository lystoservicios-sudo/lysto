'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, ChevronLeft, ExternalLink, Wallet } from 'lucide-react'
import Link from 'next/link'
import { paymentResponse } from './payment-response'
import { Card } from '@/components/ui/card'
import { Button, ButtonLink } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

type Account = { configured: boolean; linked: boolean | null; mode?: string; accountId?: string }

function connectionError(error: unknown) {
  return error instanceof Error && error.name === 'Error' && error.message
    ? error.message : 'No pudimos verificar la conexión con Mercado Pago. Revisá tu conexión e intentá otra vez.'
}

export function MarketplaceAccount({ onboarding = false }: { onboarding?: boolean }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    fetch('/api/mercadopago/account', { cache: 'no-store', signal: AbortSignal.timeout(15000) })
      .then(paymentResponse)
      .then(result => {
        if (typeof result?.configured !== 'boolean' || (result.configured && typeof result.linked !== 'boolean')) {
          throw new Error('No pudimos confirmar el estado de tu cuenta.')
        }
        if (active) setAccount(result)
      })
      .catch(failure => { if (active) setError(connectionError(failure)) })
    return () => { active = false }
  }, [revision])

  async function connect() {
    if (busy || !account?.configured) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/mercadopago/oauth/authorize', {
        method: 'POST', signal: AbortSignal.timeout(20000),
        ...(onboarding ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnTo: 'onboarding' }) } : {})
      })
      const result = await paymentResponse(response)
      if (!result?.url) throw new Error('No pudimos iniciar la autorización. Volvé a intentarlo.')
      window.location.assign(result.url)
    } catch (failure) {
      setError(connectionError(failure))
      setBusy(false)
    }
  }

  async function disconnect() {
    if (busy || !confirming || !account?.linked) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await paymentResponse(await fetch('/api/mercadopago/account', { method: 'DELETE', signal: AbortSignal.timeout(20000) }))
      if (result?.linked !== false) throw new Error('Actualizá la página para verificar la desconexión.')
      setAccount({ ...account, linked: false, accountId: undefined })
      setMessage('Conexión desactivada en Lysto. Podés revisar los permisos desde tu cuenta de Mercado Pago.')
    } catch (failure) {
      setError(connectionError(failure))
    } finally {
      setConfirming(false)
      setBusy(false)
    }
  }

  const feedback = <>
    {!account && !error && <p role="status" className="text-sm text-slate-600">Verificando la conexión…</p>}
    {error && <div role="alert" className="space-y-3 rounded-xl bg-red-50 p-4 text-sm leading-6 text-red-900">
      <p>{error}</p>
      {!account && <Button variant="secondary" onClick={() => setRevision(value => value + 1)}>Reintentar</Button>}
    </div>}
    {message && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">{message}</p>}
  </>
  if (onboarding) return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Último paso · cobros</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight">Vinculá tu cuenta de Mercado Pago</h2>
        <p className="mt-3 leading-7 text-slate-600">La cuenta debe ser tuya para recibir el pago de tus trabajos. Lysto no te pide ni almacena tu contraseña de Mercado Pago.</p>
      </div>
      <ol aria-label="Cómo vincular tu cuenta" className="grid gap-3 sm:grid-cols-3">
        {['Iniciá sesión en Mercado Pago', 'Revisá y autorizá la conexión', 'Volvés a Lysto con tu cuenta vinculada'].map((label, index) => <li key={label} className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">{index + 1}</span>
          <span className="pt-1 text-sm font-medium leading-5 text-slate-700">{label}</span>
        </li>)}
      </ol>
      {account?.linked
        ? <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p role="status" className="font-semibold text-emerald-950">Cuenta vinculada correctamente</p>
          <p className="text-sm leading-6 text-emerald-900">Ya terminaste la configuración inicial. Tu postulación queda sujeta a la revisión de Operaciones.</p>
          <ButtonLink href="/pro/dashboard">Ir al panel profesional</ButtonLink>
        </div>
        : <div className="space-y-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-5 sm:p-6">
          <p className="text-sm leading-6 text-slate-700">Mercado Pago te va a mostrar los permisos antes de confirmar. Al volver, Lysto verificará automáticamente la vinculación.</p>
          <Button disabled={busy || !account?.configured} onClick={() => void connect()}>
            {busy ? 'Abriendo Mercado Pago…' : 'Vincular cuenta con Mercado Pago'}
          </Button>
        </div>}
      {account?.configured === false && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">La vinculación todavía no está disponible. Lysto debe terminar la configuración de Mercado Pago.</p>}
      {feedback}
    </div>
  )
  return <div className="lysto-collection mx-auto max-w-3xl space-y-5">
    <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700" href="/pro/pagos">
      <ChevronLeft size={18} aria-hidden />Volver a cobros
    </Link>
    <header>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tu cuenta de Mercado Pago</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Acá administrás la cuenta donde recibís el dinero de tus trabajos.</p>
    </header>
    <Card className="grid gap-4 sm:p-6">
      {feedback}
      {account && <>
        <div className="flex items-center gap-3">
          {account.linked ? <CheckCircle2 className="text-emerald-700" size={24} aria-hidden /> : <Wallet className="text-blue-700" size={24} aria-hidden />}
          <h2 className="text-lg font-bold">{account.linked ? 'Cuenta vinculada' : account.configured ? 'Conectar cuenta' : 'Conexión pendiente'}</h2>
        </div>
        {account.mode === 'test' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Ambiente de pruebas. No uses cuentas ni dinero reales.</p>}
        {!account.configured ? <p>Lysto todavía está configurando los cobros. Podés volver a consultar más tarde.</p> : <>
          {account.linked && account.accountId && <p className="text-sm text-slate-600">Cuenta de Mercado Pago <strong>{account.accountId}</strong></p>}
          <p className="text-sm leading-6 text-slate-600">Autorizá el acceso en Mercado Pago. Lysto no te pide la contraseña. Si ya hay pagos asociados, solo podés renovar la autorización de la misma cuenta.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button disabled={busy} onClick={() => void connect()}>
              {busy && !confirming ? 'Abriendo Mercado Pago…' : account.linked ? 'Renovar autorización de esta cuenta' : 'Conectar con Mercado Pago'}
              <ExternalLink size={16} aria-hidden />
            </Button>
            {account.linked && <Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>Desconectar de Lysto</Button>}
          </div>
        </>}
      </>}
    </Card>
    <Card className="grid gap-3 sm:p-6">
      <h2 className="text-lg font-bold">Cómo se reparte cada pago</h2>
      <p className="text-sm leading-6 text-slate-600">Antes de aceptar un trabajo vas a ver el precio y la comisión de Lysto. Mercado Pago descuenta sus propios cargos de tu parte. En fallas adicionales aceptadas por el cliente, la comisión de Lysto es $0.</p>
      <ButtonLink href="/pro/pagos" variant="secondary">Ver cobros y estados</ButtonLink>
    </Card>
    <Dialog open={confirming} onOpenChange={open => { if (!busy) setConfirming(open) }} title="¿Desconectar tu cuenta?"
      description="Hasta que la vuelvas a conectar, no vas a poder recibir nuevos cobros por esta cuenta. Si tenés pagos asociados, la cuenta debe seguir vinculada.">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</Button>
        <Button variant="danger" disabled={busy} onClick={() => void disconnect()}>{busy ? 'Desconectando…' : 'Confirmar desconexión'}</Button>
      </div>
    </Dialog>
  </div>
}
