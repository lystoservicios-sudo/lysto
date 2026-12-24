'use client'

import { useEffect, useState } from 'react'
import { CalendarClock, RefreshCw } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { jobStatusLabels } from '@/lib/domain/job-status-labels'
import type { JobStatus } from '@/lib/domain/types'

type Job = {
  id: string
  request_id: string
  status: JobStatus
  scheduled_date: string | null
  scheduled_time_window: string | null
  assignment_version: number
}
type Offer = {
  id: string
  job_id: string
  status: string
  expires_at: string
  version: number
}
type Candidate = {
  id: string
  firstName: string
  lastName: string
  ratingAvg: number | null
  paymentAccountConnected: boolean
}

function preferredStart(job: Job) {
  const match = job.scheduled_time_window?.match(/(\d{1,2}):(\d{2})/)
  const time = match ? match[1].padStart(2, '0') + ':' + match[2] : '09:00'
  return job.scheduled_date ? job.scheduled_date + 'T' + time : ''
}

function toUtc(value: string) {
  return new Date(`${value}:00-03:00`).toISOString()
}

const offerDate = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short', hour12: false
})
function offerError(error: unknown, fallback: string) {
  return error instanceof Error && error.name === 'Error' && error.message ? error.message : fallback
}

export function ServiceOffers() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [role, setRole] = useState('')
  const [starts, setStarts] = useState<Record<string, string>>({})
  const [candidates, setCandidates] = useState<Record<string, Candidate[]>>({})
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState('')
  const [warning, setWarning] = useState<{ id: string; text: string } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const locked = busy || loading || Boolean(failure)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setFailure('')
    setWarning(null)
    fetch('/api/pricing/offers', { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!active) return
        setCandidates({})
        setChosen({})
        setNow(Date.now())
        setJobs(data.jobs ?? [])
        setOffers(data.offers ?? [])
        setRole(data.role)
        setStarts(
          Object.fromEntries((data.jobs ?? []).map((job: Job) => [job.id, preferredStart(job)]))
        )
      })
      .catch((error) => {
        if (active) setFailure(offerError(error, 'No pudimos actualizar las propuestas. Revisá tu conexión.'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
    }
  }, [revision])

  useEffect(() => {
    const update = () => setNow(Date.now())
    const next = Math.min(...offers.filter(o => o.status === 'pending').map(o => Date.parse(o.expires_at)).filter(at => at > now))
    if (!Number.isFinite(next)) return
    const timer = window.setTimeout(update, Math.min(2147483647, Math.max(1, next - Date.now())))
    window.addEventListener('focus', update)
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', update) }
  }, [offers, now])

  function reload() {
    setLoading(true)
    setRevision(value => value + 1)
  }
  function invalidate(jobId: string) {
    setChosen(current => ({ ...current, [jobId]: '' }))
    setCandidates(current => { const copy = { ...current }; delete copy[jobId]; return copy })
    setWarning(null)
    setMessage('')
  }
  async function findCandidates(job: Job) {
    if (locked || !starts[job.id]) return
    invalidate(job.id)
    setBusy(true)
    try {
      const query = new URLSearchParams({
        jobId: job.id,
        startsAt: toUtc(starts[job.id]),
        durationMinutes: '120',
        travelBufferMinutes: '30'
      })
      const response = await fetch(`/api/pricing/offers?${query}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setCandidates(current => ({ ...current, [job.id]: data.candidates }))
    } catch (error) {
      setWarning({ id: job.id, text: offerError(error, 'No pudimos verificar la disponibilidad. Volvé a buscar.') })
    } finally {
      setBusy(false)
    }
  }

  async function assign(job: Job) {
    if (locked || !candidates[job.id]?.some(c => c.id === chosen[job.id])) return
    setWarning(null)
    setBusy(true)
    try {
      const response = await fetch('/api/pricing/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          jobId: job.id,
          professionalId: chosen[job.id],
          startsAt: toUtc(starts[job.id]),
          durationMinutes: 120,
          travelBufferMinutes: 30,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
          expectedVersion: job.assignment_version
        })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setMessage(
        data.offer.paymentAccountConnected
          ? 'Propuesta enviada. La capacidad queda reservada durante 30 minutos.'
          : 'Propuesta enviada. El profesional deberá vincular su cuenta antes del cobro.'
      )
      reload()
    } catch (error) {
      invalidate(job.id)
      setWarning({ id: job.id, text: offerError(error, 'No pudimos confirmar el envío. Actualizá las propuestas antes de reintentar.') })
    } finally {
      setBusy(false)
    }
  }

  async function respond(offer: Offer, response: 'accepted' | 'rejected') {
    if (locked || offer.status !== 'pending') return
    if (!(Date.parse(offer.expires_at) > Date.now())) { setNow(Date.now()); return }
    setWarning(null)
    setMessage('')
    setBusy(true)
    try {
      const result = await fetch('/api/pricing/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'respond',
          offerId: offer.id,
          response,
          reason: response === 'rejected' ? reasons[offer.id] : undefined,
          expectedVersion: offer.version
        })
      })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error)
      setMessage(
        data.offer.status === 'accepted'
          ? data.offer.paymentStatus === 'approved'
            ? 'Trabajo aceptado y pago aprobado.'
            : 'Trabajo aceptado. El inicio seguirá bloqueado hasta confirmar el pago.'
          : data.offer.status === 'expired'
            ? 'La propuesta venció y volvió a la cola de asignación.'
            : 'Propuesta rechazada y devuelta a operaciones.'
      )
      reload()
    } catch (error) {
      setWarning({ id: offer.id, text: offerError(error, 'No pudimos confirmar la respuesta. Actualizá las propuestas.') })
    } finally {
      setBusy(false)
    }
  }

  const visible = offers.filter(offer => offer.status === 'accepted' || Date.parse(offer.expires_at) > now)
    .sort((a, b) => a.status === 'pending' && b.status === 'pending'
      ? Date.parse(a.expires_at) - Date.parse(b.expires_at)
      : Number(b.status === 'pending') - Number(a.status === 'pending'))
  return (
    <section className="lysto-offers space-y-4" aria-busy={busy || loading}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">Propuestas de trabajo</h2>
        <Button variant="secondary" disabled={busy || loading} onClick={reload}>
          <RefreshCw size={16} aria-hidden />{failure ? 'Reintentar' : 'Actualizar'}
        </Button>
      </div>
      {loading && <p role="status">Consultando propuestas…</p>}
      {failure && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{failure}</p>}
      {message ? (
        <p role="status" className="text-sm text-blue-800">
          {message}
        </p>
      ) : null}
      {!loading && !failure && role === 'admin' && !jobs.length ? (
        <Card className="p-5">No hay trabajos por asignar.</Card>
      ) : null}
      {!loading && !failure && role === 'professional' && !visible.length ? (
        <Card className="p-5">No tenés propuestas pendientes.</Card>
      ) : null}
      {jobs.map((job) => (
        <Card key={job.id} className="space-y-3 p-5">
          <p className="text-sm font-semibold text-blue-700">{jobStatusLabels[job.status]} · {job.id.slice(0, 8).toUpperCase()}</p>
          <h3 className="flex items-center gap-2 font-bold">
            <CalendarClock size={18} aria-hidden />
            Visita {job.scheduled_date?.split('-').reverse().join('/') ?? 'por coordinar'} {job.scheduled_time_window}
          </h3>
          <label className="block text-sm font-semibold">
            Inicio propuesto
            <input
              className="mt-1 block rounded-xl border border-slate-200 p-2"
              disabled={locked}
              type="datetime-local"
              value={starts[job.id] ?? ''}
              onChange={(event) => { invalidate(job.id); setStarts({ ...starts, [job.id]: event.target.value }) }}
            />
          </label>
          <Button disabled={locked || !starts[job.id]} onClick={() => void findCandidates(job)}>
            Verificar profesionales disponibles
          </Button>
          {warning?.id === job.id && <p role="alert" className="text-sm text-red-800">{warning.text}</p>}
          {candidates[job.id] && <p role="status" className="text-sm text-slate-600">{candidates[job.id].length
            ? 'Disponibilidad verificada. Elegí a quién enviar la propuesta.'
            : 'No hay profesionales habilitados y libres en ese horario.'}</p>}
          {candidates[job.id]?.length ? (
            <div className="flex flex-wrap gap-3">
              <select
                disabled={locked}
                aria-label="Profesional para la propuesta"
                className="max-w-full rounded-xl border border-slate-200 p-2"
                value={chosen[job.id] ?? ''}
                onChange={(event) => setChosen({ ...chosen, [job.id]: event.target.value })}
              >
                <option value="">Elegir profesional</option>
                {candidates[job.id].map((professional) => (
                  <option key={professional.id} value={professional.id}>
                    {professional.firstName} {professional.lastName}
                    {professional.ratingAvg ? ` · ${professional.ratingAvg.toFixed(1)}` : ''}
                    {!professional.paymentAccountConnected ? ' · cuenta de cobro pendiente' : ''}
                  </option>
                ))}
              </select>
              <Button disabled={locked || !chosen[job.id]} onClick={() => void assign(job)}>
                Enviar propuesta por 30 minutos
              </Button>
            </div>
          ) : null}
          <ButtonLink href={`/admin/calculadora/trabajos/${job.id}`} variant="secondary">
            Ver presupuesto y alcance
          </ButtonLink>
        </Card>
      ))}
      {visible.map((offer) => (
        <Card key={offer.id} className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">{offer.status === 'pending' ? 'Propuesta pendiente' : 'Trabajo aceptado'}</h3>
            <small className="text-slate-600">Trabajo #{offer.job_id.slice(0, 8).toUpperCase()}</small>
          </div>
          {offer.status === 'pending' && <p className="flex items-center gap-2 text-sm font-medium text-amber-900"><CalendarClock size={17} aria-hidden />Respondé antes del {offerDate.format(new Date(offer.expires_at))}</p>}
          {warning?.id === offer.id && <p role="alert" className="text-sm text-red-800">{warning.text}</p>}
          <ButtonLink href={`/pro/trabajos/${offer.job_id}`} variant="secondary">
            Revisar presupuesto, alcance y visita
          </ButtonLink>
          {offer.status === 'pending' ? (
            <>
              <textarea
                disabled={locked}
                aria-label="Motivo si rechazás"
                className="block w-full rounded-xl border border-slate-200 p-2"
                placeholder="Si rechazás, indicá el motivo (mínimo 10 caracteres)"
                value={reasons[offer.id] ?? ''}
                onChange={(event) => setReasons({ ...reasons, [offer.id]: event.target.value })}
              />
              <div className="flex flex-wrap gap-3">
                <Button disabled={locked} onClick={() => void respond(offer, 'accepted')}>
                  Aceptar propuesta
                </Button>
                <Button
                  variant="secondary"
                  disabled={locked || (reasons[offer.id]?.trim().length ?? 0) < 10}
                  onClick={() => void respond(offer, 'rejected')}
                >
                  Rechazar con motivo
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-600">Revisá el estado del pago en el detalle antes de iniciar la visita.</p>
          )}
        </Card>
      ))}
    </section>
  )
}
