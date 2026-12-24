'use client'
import { useEffect, useRef, useState } from 'react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import type { QuoteInput, ServiceQuote } from '@/lib/pricing/service-quote'
import { QuoteBreakdown } from './quote-breakdown'
import { moreStyles } from '@/components/customer/more/more-ui'
type SavedQuote = {
  id: string
  customer_id: string
  input: QuoteInput
  address: { street: string; number: string; city: string; province: string }
  quote: ServiceQuote
  status: string
  request_id: string | null
  expires_at: string
  version: number
  revision: number
  previous_quote_id: string | null
}
const reviewKey = (row: SavedQuote) => row.id + ':' + row.version
const localDate = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires'
})
export function SavedQuotes({
  internal = false,
  canReview = true,
  revision = 0,
  onRecalculate,
  heading = 'Presupuestos guardados',
  description
}: {
  internal?: boolean
  canReview?: boolean
  revision?: number
  onRecalculate?: (quote: SavedQuote) => void
  heading?: string
  description?: string
}) {
  const [rows, setRows] = useState<SavedQuote[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const openedTarget = useRef('')
  const canRecalculate = Boolean(onRecalculate)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(false)
    fetch('/api/pricing/quotes', { cache: 'no-store', signal: AbortSignal.timeout(15000) })
      .then(async (res) => {
        const data = await res.json()
        if (!active) return
        if (res.ok) {
          if (!Array.isArray(data.quotes)) throw new Error('quotes_unavailable')
          let loaded: SavedQuote[] = data.quotes
          const target = internal && canRecalculate ? window.location.hash.slice('#presupuesto-'.length) : ''
          if (window.location.hash.startsWith('#presupuesto-') && /^[a-f0-9-]{36}$/i.test(target) && !loaded.some(row => row.id === target)) {
            const result = await fetch('/api/pricing/quotes?quoteId=' + target, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
            const detail = await result.json()
            if (!active) return
            if (result.ok && detail.quotes?.[0]?.id === target) loaded = [detail.quotes[0], ...loaded]
            else setMessage('No pudimos localizar el presupuesto que querías recalcular.')
          }
          setRows(loaded)
          setNextCursor(data.nextCursor ?? null)
        } else setLoadError(true)
      })
      .catch(() => {
        if (!active) return
        setLoadError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [revision, refresh, internal, canRecalculate])
  useEffect(() => {
    if (!internal || !onRecalculate || loading || loadError) return
    const hash = window.location.hash.slice(1)
    if (!hash.startsWith('presupuesto-') || openedTarget.current === hash) return
    const target = document.getElementById(hash)
    if (target instanceof HTMLDetailsElement) {
      target.open = true
      openedTarget.current = hash
      target.querySelector('summary')?.focus({ preventScroll: true })
      target.scrollIntoView?.({ block: 'start' })
    }
  }, [rows, internal, onRecalculate, loading, loadError])
  async function act(row: SavedQuote) {
    const reason = reasons[reviewKey(row)]?.trim() ?? ''
    if (busy || loading || loadError || (internal && (!canReview || reason.length < 15))) return
    if (Date.parse(row.expires_at) <= Date.now()) {
      setMessage('El presupuesto venció. Actualizalo antes de continuar.')
      return
    }
    setBusy(row.id)
    try {
      const response = await fetch(
        internal ? '/api/pricing/quotes' : '/api/customer/request/submit',
        {
          method: internal ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            internal
              ? { quoteId: row.id, expectedVersion: row.version, reason }
              : { quoteId: row.id, expectedVersion: row.version }
          ),
          signal: AbortSignal.timeout(15000)
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      if (internal && (data.result?.id !== row.id || data.result.status !== 'ready')) throw new Error('Volvé a consultar el presupuesto antes de continuar.')
      setReasons(values => ({ ...values, [reviewKey(row)]: '' }))
      setRefresh((value) => value + 1)
      setMessage(
        internal
          ? 'Alcance verificado. El cliente ya puede aceptar este presupuesto.'
          : 'Solicitud registrada y pendiente de asignación. No se realizó ningún cobro.'
      )
    } catch (error) {
      try {
        const recovery = await fetch(`/api/pricing/quotes?quoteId=${row.id}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000)
        })
        if (!recovery.ok)
          throw new Error('No se pudo verificar el estado. Volvé a consultar antes de reintentar.')
        const data = await recovery.json()
        const persisted: SavedQuote | undefined = data.quotes[0]
        if (!persisted || persisted.id !== row.id) throw new Error('quote_unavailable')
        setRows((current) => current.map((item) => (item.id === row.id ? persisted : item)))
        setMessage(
          internal && persisted.status === 'ready'
            ? 'Alcance verificado. El cliente ya puede aceptar este presupuesto.'
            : !internal && persisted.status === 'accepted'
            ? 'Solicitud registrada. Recuperamos la confirmación del servidor; no se realizó ningún cobro.'
            : error instanceof Error && error.name === 'Error'
              ? error.message
              : 'La operación no se confirmó. Podés reintentar con el estado actualizado.'
        )
      } catch {
        if (internal) setLoadError(true)
        else setMessage('No se pudo verificar el estado. Volvé a consultar antes de reintentar.')
      }
    } finally {
      setBusy(null)
    }
  }
  async function more() {
    if (!nextCursor || busy) return
    setBusy('page')
    try {
      const response = await fetch(`/api/pricing/quotes?cursor=${encodeURIComponent(nextCursor)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setRows((previous) => [
        ...previous,
        ...data.quotes.filter((row: SavedQuote) => !previous.some((item) => item.id === row.id))
      ])
      setNextCursor(data.nextCursor)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar la página.')
    } finally {
      setBusy(null)
    }
  }
  const readReady = !loading && !loadError
  return (
    <section className={internal ? 'adm-quotes adm-stack' : 'space-y-4'}>
      <div>
        <h2 className="text-2xl font-black">{heading}</h2>
        {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      </div>
      {loading ? <p role="status" aria-busy="true" className={internal ? 'adm-notice' : moreStyles.notice}>Cargando presupuestos…</p> : null}
      {loadError ? <div role="alert" className={internal ? 'adm-stack' : moreStyles.error}>
        <p>No pudimos consultar tus presupuestos. Volvé a intentarlo para ver el estado actualizado.</p>
        <button type="button" className={internal ? 'adm-button adm-button-secondary' : moreStyles.textAction} onClick={() => { setMessage(''); setRefresh((value) => value + 1) }}>Volver a consultar presupuestos</button>
      </div> : null}
      {message && readReady ? (
        <p role="status" className="text-sm text-blue-800">
          {message}
        </p>
      ) : null}
      {readReady && !rows.length ? (
        <Card className="p-5 text-sm text-slate-600">
          {internal ? 'No hay presupuestos para revisar.' : 'No hay presupuestos disponibles para esta cuenta.'}
        </Card>
      ) : null}
      {(readReady ? rows : []).map((row) => {
        const reason = reasons[reviewKey(row)] ?? ''
        const reviewable = !['accepted', 'superseded', 'ready'].includes(row.status)
        return (
        <details
          key={row.id}
          id={`presupuesto-${row.id}`}
          data-quote-id={row.id}
          className="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <summary className="cursor-pointer font-semibold">
            {row.address.street} {row.address.number} · {row.quote.scope} · ${' '}
            {row.quote.total.toLocaleString('es-AR')} · Revisión {row.revision} ·{' '}
            {row.status === 'superseded'
              ? 'Reemplazado'
              : row.status === 'accepted'
                ? 'Aceptado'
                : row.status === 'ready'
                  ? 'Listo para aceptar'
                  : 'En revisión'}
          </summary>
          <div className="mt-4 space-y-4">
            <QuoteBreakdown quote={row.quote} internal={internal} status={row.status} />
            <p className="text-xs text-slate-500">
              Vencimiento · {localDate.format(new Date(row.expires_at))}
            </p>
            {internal && canReview && !['accepted','superseded'].includes(row.status) && Date.parse(row.expires_at) <= Date.now() ? (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-950">
                  Este presupuesto venció el {localDate.format(new Date(row.expires_at))}. Actualizá los importes antes de ofrecerlo.
                </p>
                {!onRecalculate && <ButtonLink
                  href={`/admin/calculadora#presupuesto-${row.id}`}
                  variant="secondary"
                >
                  Recalcular presupuesto
                </ButtonLink>}
              </div>
            ) : internal && canReview && reviewable ? (
              <div className="adm-field">
                <label className="block text-sm font-semibold">
                  Verificación de alcance, costos y exclusiones
                  <Input
                    maxLength={2000}
                    disabled={Boolean(busy)}
                    value={reason}
                    onChange={(event) => {
                      const text = event.target.value
                      setReasons(values => ({ ...values, [reviewKey(row)]: text }))
                    }}
                    placeholder="Qué importes y condiciones verificaste"
                  />
                </label>
              {reason.trim().length < 15 && <p className="text-sm text-slate-600">
                Para habilitar la revisión, ingresá un fundamento de al menos 15 caracteres.
              </p>}
              </div>
            ) : null}
            {row.previous_quote_id ? (
              <p className="text-xs text-slate-500">
                Reemplaza al presupuesto {row.previous_quote_id}.
              </p>
            ) : null}
            {row.status === 'superseded' ? (
              <p className="text-sm text-slate-600">
                Consultá la revisión más reciente para continuar.
              </p>
            ) : row.status !== 'accepted' ? (
              <div className="flex flex-wrap gap-3">
                {(!internal || (reviewable && canReview && Date.parse(row.expires_at) > Date.now())) && <Button
                  disabled={
                    Boolean(busy) ||
                    (internal && !canReview) ||
                    Date.parse(row.expires_at) <= Date.now() ||
                    (internal ? reason.trim().length < 15 : row.status !== 'ready')
                  }
                  onClick={() => void act(row)}
                >
                  {busy === row.id
                    ? 'Guardando…'
                    : internal
                      ? 'Validar alcance e importes'
                      : 'Aceptar y solicitar profesional'}
                </Button>}
                {internal && onRecalculate ? (
                  <Button disabled={Boolean(busy)} variant="secondary" onClick={() => onRecalculate(row)}>
                    Recalcular nueva versión
                  </Button>
                ) : null}
              </div>
            ) : row.request_id ? (
              <ButtonLink
                href={
                  internal
                    ? `/admin/calculadora/solicitudes/${row.request_id}`
                    : `/app/solicitudes/${row.request_id}`
                }
                variant="secondary"
              >
                Ver solicitud
              </ButtonLink>
            ) : <p>La solicitud todavía no está disponible.</p>}
          </div>
        </details>
      )})}
      {readReady && nextCursor ? (
        <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void more()}>
          Cargar más presupuestos
        </Button>
      ) : null}
    </section>
  )
}
