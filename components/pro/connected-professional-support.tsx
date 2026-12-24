'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { privateRequest, requestError } from '@/lib/http/private-client'
import { closedSupportCase, supportCategories, supportPriorityLabels, teamSupportStatusLabels } from '@/lib/support/customer-content'
import { ProPage, ProPanel } from './pro-ui'

type SupportCase = {
  id: string
  jobId: string | null
  category: string
  status: string
  severity: string
  description: string
  dueAt: string | null
  publicResolution: string | null
  version: number
  events: { id: string; type: string; message: string | null }[]
}

type Props = {
  jobs: { id: string; label: string }[]
  initialJobId?: string
  jobsUnavailable?: boolean
  hasOlderJobs?: boolean
}

const date = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'
})

function ProfessionalReply({ item, onSent }: { item: SupportCase; onSent: () => Promise<void> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current || text.trim().length < 2) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const result = await privateRequest<{ case: { id: string } }>(`/api/support/cases/${item.id}`, 'PATCH', {
        action: 'professional_replied', publicMessage: text.trim(), expectedVersion: item.version
      })
      if (result.case?.id !== item.id) throw new Error('Actualizá las consultas para comprobar si llegó la respuesta.')
      await onSent()
    } catch (failure) {
      setError(requestError(failure))
      lock.current = false
      setBusy(false)
    }
  }
  return <form className="pro-stack" onSubmit={submit}>
    <label className="pro-field">Tu respuesta
      <Textarea value={text} onChange={event => setText(event.target.value)} required minLength={2} maxLength={3000} disabled={busy} />
    </label>
    <small>La respuesta quedará visible para quienes participan en la consulta.</small>
    <Button type="submit" disabled={busy || text.trim().length < 2}>Enviar respuesta</Button>
    {error && <p role="alert">{error}</p>}
  </form>
}

export function ConnectedProfessionalSupport({ jobs, initialJobId, jobsUnavailable, hasOlderJobs }: Props) {
  const [cases, setCases] = useState<SupportCase[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [answered, setAnswered] = useState<Record<string, number>>({})
  const [jobId, setJobId] = useState(() =>
    !initialJobId ? '' : jobs.some(job => job.id === initialJobId) ? initialJobId : 'unavailable')
  const command = useRef<{ input: string; key: string } | null>(null)
  const submitting = useRef(false)
  const generation = useRef(0)

  const load = useCallback(async () => {
    const ticket = ++generation.current
    setLoading(true)
    setLoadFailed(false)
    try {
      const result = await privateRequest<{ cases: SupportCase[] }>('/api/support/cases?limit=30')
      if (ticket === generation.current) setCases(result.cases)
    } catch {
      if (ticket === generation.current) setLoadFailed(true)
    } finally {
      if (ticket === generation.current) setLoading(false)
    }
  }, [])
  useEffect(() => {
    const counter = generation
    void load()
    return () => { counter.current++ }
  }, [load])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || jobId === 'unavailable') return
    const form = event.currentTarget
    const fields = new FormData(form)
    const category = fields.get('category')
    const description = String(fields.get('description') ?? '').trim()
    setMessage('')
    if (description.length < 10) {
      setError('Contanos qué pasó con al menos 10 caracteres.')
      return
    }
    submitting.current = true
    setSending(true)
    setError('')
    try {
      const input = JSON.stringify([jobId, category, description])
      if (command.current?.input !== input) command.current = { input, key: crypto.randomUUID() }
      const result = await privateRequest<{ case: { id: string } }>('/api/support/cases', 'POST', {
        jobId: jobId || undefined, category, description,
        hasSafetyRisk: category === 'safety', paymentBlocked: category === 'payment',
        customerWaiting: false, evidenceIds: [], idempotencyKey: command.current.key
      })
      if (!result.case?.id) throw new Error('No pudimos confirmar el envío. Volvé a intentar con los mismos datos.')
      command.current = null
      form.reset()
      setMessage('Consulta creada. Podés seguirla en Mis consultas.')
      await load()
    } catch (failure) {
      setError(requestError(failure))
    } finally {
      submitting.current = false
      setSending(false)
    }
  }

  const needsReply = (item: SupportCase) => item.status === 'waiting_professional' && answered[item.id] !== item.version
  const awaiting = cases.filter(needsReply)
  const ordered = [...awaiting, ...cases.filter(item => !needsReply(item))]
  return (
    <ProPage title="Soporte" description="Consultá sobre una visita, un pago o tu cuenta."
      back={{ href: '/pro/mas', label: 'Más' }}>
      {cases.length > 0 && <a className="pro-case-jump" href="#consultas">
        {awaiting.length ? awaiting.length === 1 ? 'Tenés una consulta para responder' : 'Tenés ' + awaiting.length + ' consultas para responder' : 'Ver mis consultas'}
      </a>}
      <div className="pro-two-col pro-support">
        <ProPanel title="Nueva consulta">
          <form onSubmit={submit} className="pro-stack">
            <label className="pro-field min-w-0">
              Trabajo (opcional)
              <select className="w-full min-w-0 rounded-xl border border-slate-300 p-3" name="jobId"
                value={jobId} onChange={event => setJobId(event.target.value)} disabled={sending}>
                {jobId === 'unavailable' && <option disabled value="unavailable">Elegí una opción</option>}
                <option value="">Consulta sin trabajo asociado</option>
                {jobs.map(job => <option key={job.id} value={job.id}>{job.label}</option>)}
              </select>
            </label>
            {jobsUnavailable && <p role="alert">No pudimos cargar los trabajos. Podés recargar la página o enviar una consulta general.</p>}
            {jobId === 'unavailable' && <p role="alert">No pudimos verificar el trabajo del enlace. Elegí otro trabajo o una consulta sin trabajo asociado.</p>}
            {jobId && jobId !== 'unavailable' && <Link href={`/pro/trabajos/${jobId}`}>Volver al trabajo seleccionado</Link>}
            {jobId && jobId !== 'unavailable' && <small>El cliente también podrá ver la consulta asociada al trabajo.</small>}
            {hasOlderJobs && <p className="pro-muted">Para consultar por un trabajo anterior, abrilo desde <Link href="/pro/trabajos">Trabajos</Link> y elegí Ayuda con el servicio.</p>}
            <label className="pro-field">
              Tema
              <select name="category" disabled={sending} className="w-full rounded-xl border border-slate-300 p-3">
                <option value="delay">Agenda o demora</option>
                <option value="payment">Pago</option>
                <option value="quality">Calidad</option>
                <option value="safety">Seguridad</option>
                <option value="other">Otro</option>
              </select>
            </label>
            <label className="pro-field">
              ¿Qué pasó?
              <Textarea name="description" disabled={sending} required minLength={10} maxLength={3000} placeholder="Describí el problema con al menos 10 caracteres." />
            </label>
            <Button type="submit" disabled={sending || jobId === 'unavailable'}>
              {sending ? 'Enviando…' : 'Crear consulta'}
            </Button>
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
          </form>
        </ProPanel>
        <ProPanel id="consultas" title="Mis consultas">
          {loading && <p role="status">Actualizando consultas…</p>}
          {loadFailed && <p role="alert">No pudimos actualizar tus consultas.</p>}
          {!loading && <Button variant="secondary" onClick={() => void load()}>{loadFailed ? 'Reintentar' : 'Actualizar consultas'}</Button>}
          {ordered.map(item => (
            <article key={item.id} data-reply={needsReply(item) || undefined} className="grid gap-2 break-words border-b border-slate-100 py-3">
              <strong>{supportCategories.find(c => c.value === item.category)?.label ?? 'Consulta'} · {teamSupportStatusLabels[item.status] ?? 'En seguimiento'}</strong>
              <p className="pro-muted">{item.description}</p>
              {item.events?.map(event => event.message && event.type !== 'opened' && event.message !== item.publicResolution &&
                <p key={event.id}>{event.message}</p>)}
              {item.publicResolution && <p>{item.publicResolution}</p>}
              {answered[item.id] !== undefined && <p role="status">Respuesta enviada.</p>}
              {needsReply(item) &&
                <ProfessionalReply item={item} onSent={async () => {
                  setAnswered(previous => ({ ...previous, [item.id]: item.version }))
                  await load()
                }} />}
              {!closedSupportCase(item.status) && <small>
                Prioridad {supportPriorityLabels[item.severity] ?? 'en evaluación'}
                {item.dueAt && ` · vence ${date.format(new Date(item.dueAt))}`}
              </small>}
              {item.jobId && jobs.some(job => job.id === item.jobId) &&
                <Link href={`/pro/trabajos/${item.jobId}`}>Ver trabajo</Link>}
            </article>
          ))}
          {!loading && !loadFailed && !cases.length && !message && <p className="pro-muted">Todavía no creaste consultas.</p>}
        </ProPanel>
      </div>
    </ProPage>
  )
}
