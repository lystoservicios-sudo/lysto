'use client'
import { useEffect, useRef, useState } from 'react'
import { paymentResponse } from './payment-response'
import { Card } from '@/components/ui/card'
import { Button, ButtonLink } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { paymentStatusLabels } from '@/lib/payments/checkout-contract'

type Checkout = {
  id: string
  job_id: string
  extra_id: string | null
  amount: string
  marketplace_fee: string
  professional_amount: string
  status: string
  live_mode: boolean
  expires_at: string
  created_at?: string
  review_reason: string | null
  observations: Array<{
    paymentId: string
    status: string
    providerFee: number | null
    netReceived: number | null
    refunded: number
  }>
}
const emptyCheckouts: Checkout[] = []
const ars = (n: string | number) =>
  Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })
type PanelProps = {
  jobId?: string
  jobStatus?: string
  serviceAmount?: number | null
  role?: string
  extras?: Array<{ id: string; fault: string; amount: number; status: string }>
  readOnly?: boolean
  onBusyChange?: (busy: boolean) => void
}

const pageSize = 6
const paymentDate = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium', timeStyle: 'short', hour12: false, timeZone: 'America/Argentina/Buenos_Aires'
})
function visibleStatus(row: Checkout) {
  return row.status === 'ready' && Date.parse(row.expires_at) <= Date.now() ? 'expired' : row.status
}

export function PaymentPanel(props: PanelProps) {
  return <PaymentList key={JSON.stringify([props.jobId, props.role])} {...props} />
}

function PaymentList({
  jobId,
  jobStatus,
  serviceAmount,
  role,
  extras = [],
  readOnly = false,
  onBusyChange
}: PanelProps) {
  const [snapshot, setSnapshot] = useState<{
    jobId?: string; revision: number; rows: Checkout[]; role?: string; failed?: boolean
  } | null>(null),
    [message, setMessage] = useState('Cargando pagos…'),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0)
  const current = snapshot?.revision === revision && snapshot.jobId === jobId ? snapshot : null
  const rows = current?.rows ?? emptyCheckouts
  const actor = current?.role ?? role
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const statuses = Array.from(new Set(rows.map(visibleStatus)))
  const filtered = !status ? rows : rows.filter(row => visibleStatus(row) === status)
  const visible = jobId ? rows : filtered.slice(0, limit)
  const checkedReturn = useRef(false)
  const [closing, setClosing] = useState<Checkout | null>(null)
  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])
  useEffect(() => () => { onBusyChange?.(false) }, [onBusyChange])
  useEffect(() => {
    let active = true
    fetch(`/api/mercadopago/checkouts${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`, {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    })
      .then(async (r) => {
        const b = await paymentResponse(r)
        if (active) {
          if ((role && b?.role !== role) || !Array.isArray(b?.checkouts) || (jobId && b.checkouts.some((row: Checkout) => row.job_id !== jobId))) {
            throw new Error('No pudimos verificar los pagos del servicio.')
          }
          setSnapshot({ jobId, revision, role: b.role, rows: b.checkouts })
          setMessage('')
        }
      })
      .catch((e) => {
        if (active) {
          setSnapshot({ jobId, revision, rows: [], failed: true })
          setMessage(e instanceof TypeError || e instanceof DOMException ? 'No pudimos consultar los pagos. Revisá tu conexión y volvé a intentar.' : e.message)
        }
      })
    return () => {
      active = false
    }
  }, [jobId, role, revision])
  useEffect(() => {
    if (checkedReturn.current || !jobId || rows.length === 0) return
    const url = new URL(window.location.href)
    if (!['retorno', 'pendiente', 'reintentar'].includes(url.searchParams.get('pago') ?? '')) return
    const requestedId = url.searchParams.get('checkout')
    const checkout = requestedId
      ? rows.find((row) => row.id === requestedId)
      : rows.find((row) => !['approved', 'refunded', 'partially_refunded'].includes(row.status))
    if (!checkout) return
    checkedReturn.current = true
    url.searchParams.delete('pago')
    url.searchParams.delete('checkout')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    setBusy(true)
    setMessage('Verificando el pago con Mercado Pago…')
    void fetch('/api/mercadopago/checkouts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ checkoutId: checkout.id, action: 'reconcile_return' })
    }).then(paymentResponse)
      .then(() => setRevision((n) => n + 1))
      .catch((error) => {
        setSnapshot({ jobId, revision, rows: [], failed: true })
        setMessage(error instanceof Error ? error.message : 'No se pudo verificar el pago.')
      })
      .finally(() => setBusy(false))
  }, [jobId, rows, revision])
  async function pay(extraId?: string) {
    setBusy(true)
    try {
      const r = await fetch('/api/mercadopago/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, extraId })
      })
      const b = await paymentResponse(r)
      if (b?.status === 'ready' && b.initPoint) window.location.assign(b.initPoint)
      else if (b?.status === 'approved') {
        setRevision((n) => n + 1)
        setMessage('El pago ya está registrado.')
      } else {
        setSnapshot({ jobId, revision, rows: [], failed: true })
        setMessage('No pudimos confirmar el estado del pago. Volvé a consultarlo antes de intentar pagar.')
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo preparar el pago.')
    } finally {
      setBusy(false)
    }
  }
  async function refresh(id: string, action = 'reconcile') {
    setBusy(true)
    try {
      const r = await fetch('/api/mercadopago/checkouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkoutId: id, action })
      })
      await paymentResponse(r)
      setRevision((n) => n + 1)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo actualizar el estado.')
    } finally {
      setBusy(false)
    }
  }
  async function close(id: string) {
    setBusy(true)
    try {
      await paymentResponse(
        await fetch('/api/payments/refund-requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'closeCheckout', checkoutId: id })
        })
      )
      setRevision((n) => n + 1)
      setClosing(null)
      setMessage('El enlace quedó cerrado y verificado en Mercado Pago.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo cerrar el enlace.')
    } finally {
      setBusy(false)
    }
  }
  const payableJob =
    jobId &&
    !readOnly &&
    !['pending_assignment', 'pending_professional_acceptance'].includes(
      jobStatus ?? 'pending_assignment'
    ) &&
    !jobStatus?.startsWith('cancelled')
  const targets = [
    { id: null as string | null, label: 'Servicio presupuestado' },
    ...extras
      .filter((e) => e.status === 'accepted')
      .map((e) => ({ id: e.id, label: `Adicional: ${e.fault}` }))
  ]
  return (
    <Card className="lysto-payments space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Pagos con Mercado Pago</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            {actor === 'customer'
              ? 'Pagás el total acordado. Esperá la confirmación de Mercado Pago antes de volver a pagar.'
              : jobId ? 'Consultá el estado del servicio y sus adicionales.'
              : 'Revisá los movimientos más recientes y consultá su estado en Mercado Pago.'}
          </p>
        </div>
        {actor === 'professional' ? (
          <ButtonLink href="/pro/mercadopago" variant="secondary">
            Mi cuenta de cobro
          </ButtonLink>
        ) : null}
        {actor === 'admin' ? (
          <ButtonLink href="/admin/calculadora" variant="secondary">
            Configurar comisión
          </ButtonLink>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">
          {message}
        </p>
      ) : null}
      {current?.failed ? (
        <Button variant="secondary" disabled={busy} onClick={() => {
          setMessage('Cargando pagos…')
          setRevision(n => n + 1)
        }}>Volver a consultar pagos</Button>
      ) : null}
      {readOnly && actor === 'customer' ? (
        <p className="text-sm">Los pagos de este servicio se consultan sin iniciar un nuevo cobro.</p>
      ) : null}
      {jobId && actor === 'customer' && !payableJob && !readOnly ? (
        <p className="text-sm">El pago se habilita cuando el profesional acepta el trabajo.</p>
      ) : null}
      {jobId && actor === 'customer' && payableJob && current && !current.failed
        ? targets.map((target) => {
            const c = rows.find((r) => r.extra_id === target.id)
            const allowed = !c || ['creating', 'ready', 'rejected', 'cancelled'].includes(c.status)
            return (
              <div
                key={target.id ?? 'service'}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4"
              >
                <p className="font-semibold">{target.label}</p>
                <Button
                  disabled={busy || !allowed || (!!c && Date.parse(c.expires_at) <= Date.now())}
                  onClick={() => void pay(target.id ?? undefined)}
                >
                  {c?.status === 'approved'
                    ? 'Pagado'
                    : allowed
                      ? target.id === null && serviceAmount != null
                        ? `Pagar ${ars(serviceAmount)} con Mercado Pago`
                        : 'Pagar con Mercado Pago'
                      : (paymentStatusLabels[c?.status ?? ''] ?? 'Consultar estado')}
                </Button>
              </div>
            )
          })
        : null}
      {current && !current.failed && !rows.length && !message ? (
        <p className="text-sm text-slate-500">Todavía no hay pagos registrados.</p>
      ) : null}
      {!jobId && current && !current.failed && (rows.length > pageSize || status) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="grid gap-1 text-sm font-semibold">
            Filtrar por estado
            <select className="lysto-control min-h-11 rounded-xl border px-3" value={status}
              onChange={event => { setStatus(event.target.value); setLimit(pageSize) }}>
              <option value="">Todos los estados</option>
              {Array.from(new Set([...statuses, ...(status ? [status] : [])])).map(value =>
                <option key={value} value={value}>{paymentStatusLabels[value] ?? 'A verificar'}</option>)}
            </select>
          </label>
          <p role="status" className="text-sm text-slate-600">{visible.length} de {filtered.length} movimientos</p>
        </div>
      ) : null}
      {visible.map((c) => (
        <article key={c.id} className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-bold">
              {c.extra_id ? Number(c.marketplace_fee) === 0 ? 'Adicional sin comisión Lysto' : 'Cobro adicional' : 'Servicio inicial'} · {ars(c.amount)}
            </h3>
            <span className="lysto-summary-state" data-state={visibleStatus(c)}>
              {paymentStatusLabels[visibleStatus(c)] ?? 'Estado a verificar'}
              {!c.live_mode ? ' · Prueba' : ''}
            </span>
          </div>
          {c.created_at && Number.isFinite(Date.parse(c.created_at)) && (
            <time dateTime={c.created_at} className="block text-sm text-slate-600">{paymentDate.format(new Date(c.created_at))}</time>
          )}
          {actor !== 'customer' ? (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                Comisión Lysto: <strong>{ars(c.marketplace_fee)}</strong>
              </div>
              <div>
                Profesional antes de cargos: <strong>{ars(c.professional_amount)}</strong>
              </div>
            </dl>
          ) : null}
          {c.observations.map((p) => (
            <div key={p.paymentId} className="rounded-xl bg-slate-50 p-3 text-sm">
              <p>
                Pago {p.paymentId} · {paymentStatusLabels[p.status] ?? 'Estado a verificar'}
              </p>
              {actor !== 'customer' ? (
                <p>
                  Cargos informados por Mercado Pago: {p.providerFee == null ? 'Sin informar' : ars(p.providerFee)} · Neto informado:{' '}
                  {p.netReceived === null ? 'Pendiente' : ars(p.netReceived)}
                </p>
              ) : null}
              {Number(p.refunded) > 0 ? <p>Reembolsado: {ars(p.refunded)}</p> : null}
            </div>
          ))}
          {c.status === 'review' ? (
            <p className="text-sm text-amber-900">
              Hay una diferencia que debe revisar el equipo. No vuelvas a pagar.
              {actor === 'admin' && c.review_reason ? ` Motivo: ${c.review_reason}` : ''}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => void refresh(c.id)}>
              Consultar estado en Mercado Pago
            </Button>
            {actor === 'admin' &&
            Date.parse(c.expires_at) <= Date.now() &&
            ['ready', 'expired', 'rejected', 'cancelled'].includes(c.status) ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void refresh(c.id, 'renew')}
              >
                Renovar enlace vencido
              </Button>
            ) : null}
            {actor === 'admin' &&
            ['ready', 'expired', 'rejected', 'cancelled', 'review'].includes(c.status) ? (
              <Button variant="secondary" disabled={busy} onClick={() => { setMessage(''); setClosing(c) }}>
                Cerrar enlace para cancelación
              </Button>
            ) : null}
            {!jobId ? (
              <ButtonLink
                href={`/${actor === 'customer' ? 'app' : actor === 'professional' ? 'pro' : 'admin/calculadora'}/trabajos/${c.job_id}`}
                variant="ghost"
              >
                Ver trabajo
              </ButtonLink>
            ) : null}
          </div>
        </article>
      ))}
      {!jobId && filtered.length > limit && (
        <Button className="w-full" variant="secondary" onClick={() => setLimit(value => value + pageSize)}>
          Ver más movimientos
        </Button>
      )}
      <Dialog open={Boolean(closing)} onOpenChange={open => { if (!open && !busy) setClosing(null) }} title="Cerrar enlace de pago">
        {closing ? <div className="space-y-3">
          <p>Servicio #{closing.job_id.slice(0, 8)} · Importe {ars(closing.amount)}</p>
          <p>Se verificará el cierre del enlace en Mercado Pago para continuar con la cancelación. Esta acción no devuelve dinero.</p>
          {message ? <p role="status">{message}</p> : null}
          <Button disabled={busy} onClick={() => void close(closing.id)}>{busy ? 'Cerrando…' : 'Confirmar cierre del enlace'}</Button>
        </div> : null}
      </Dialog>
    </Card>
  )
}
