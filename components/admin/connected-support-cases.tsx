'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { privateRequest, requestError } from '@/lib/http/private-client'
import { supportCategories, supportPriorityLabels, teamSupportStatusLabels } from '@/lib/support/customer-content'
import { Badge, Button, Field, Header, Notice, Panel } from './admin-ui'

type Case = {
  id: string
  jobId: string | null
  category: string
  status: string
  severity: string
  description: string
  dueAt: string | null
  assignedTo: string | null
  publicResolution: string | null
  version: number
  createdAt: string
  warrantyClaim: {
    id: string
    status: string
    version: number
    coverageEligible: boolean
    coverageUntil: string | null
    revisitJobId: string | null
  } | null
  events: {
    id: string
    type: string
    message: string | null
    internalNote: string | null
    createdAt: string
  }[]
}
const actions: Record<string, string> = {
  start_review: 'Iniciar revisión', wait_customer: 'Esperar cliente', wait_professional: 'Esperar profesional',
  resolve: 'Resolver', reject: 'Rechazar', reopen: 'Reabrir',
  approve_warranty: 'Aprobar garantía y crear revisita sin cargo', reject_warranty: 'Rechazar cobertura'
}
const eventLabels: Record<string, string> = {
  opened: 'Consulta recibida', status_changed: 'Actualización', reopened: 'Reapertura',
  communication_failed: 'No se pudo contactar', revisit_created: 'Revisita creada',
  warranty_decided: 'Decisión de garantía', customer_replied: 'Respuesta del cliente'
}
function availableActions(item: Case, canDecideWarranty: boolean) {
  const allowed = item.status === 'open' ? ['start_review', 'reject']
    : item.status === 'in_review' ? ['wait_customer', 'wait_professional', 'resolve', 'reject']
    : ['resolved', 'rejected'].includes(item.status) ? ['reopen'] : []
  const claim = item.warrantyClaim
  if (canDecideWarranty && claim && !['approved', 'rejected', 'completed'].includes(claim.status)) {
    if (claim.coverageEligible) allowed.push('approve_warranty')
    allowed.push('reject_warranty')
  }
  return allowed
}
const date = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short'
})
type Draft = { action: string; reason: string; internalNote: string }
const emptyDraft: Draft = { action: '', reason: '', internalNote: '' }
type Props = { warranty?: boolean; initialCaseId?: string; canDecideWarranty?: boolean }
export function ConnectedSupportCases({ warranty = false, initialCaseId, canDecideWarranty = false }: Props) {
  const [cases, setCases] = useState<Case[]>([]),
    [selected, setSelected] = useState(initialCaseId ?? ''),
    [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [loadFailed, setLoadFailed] = useState(false),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const saving = useRef(false)
  const generation = useRef(0)
  const load = useCallback(async () => {
    const ticket = ++generation.current
    setBusy(true)
    setError('')
    try {
      const r = await privateRequest<{ cases: Case[] }>('/api/support/cases?limit=100')
      if (ticket !== generation.current) return
      const rows = warranty ? r.cases.filter((c) => c.category === 'warranty') : r.cases
      setCases(rows)
      setSelected((s) => s || rows[0]?.id || '')
      setLoadFailed(false)
    } catch {
      if (ticket === generation.current) setLoadFailed(true)
    } finally {
      if (ticket === generation.current) setBusy(false)
    }
  }, [warranty])
  useEffect(() => {
    const counter = generation
    void load()
    return () => { counter.current++ }
  }, [load])
  const current = cases.find((c) => c.id === selected)
  const allowed = current ? availableActions(current, canDecideWarranty) : []
  const draft = drafts[selected] ?? emptyDraft
  const decision = draft.action === 'approve_warranty' || draft.action === 'reject_warranty'
  function change(patch: Partial<Draft>) {
    setDrafts(all => ({ ...all, [selected]: { ...(all[selected] ?? emptyDraft), ...patch } }))
    setMessage('')
    setError('')
  }
  async function act(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!current || saving.current || busy || loadFailed || !allowed.includes(draft.action)) return
    const { action } = draft
    const reason = draft.reason.trim()
    const note = draft.internalNote.trim()
    if (reason.length < 10 || (!decision && note.length === 1)) {
      setError('La respuesta necesita al menos 10 caracteres y la nota, si la usás, al menos 2.')
      return
    }
    saving.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (decision) {
        if (!current.warrantyClaim) throw new Error('El caso no tiene garantía vinculada.')
        const result = await privateRequest<{ claim: { id: string } }>(`/api/warranty/claim/${current.warrantyClaim.id}`, 'PATCH', {
          decision: action === 'approve_warranty' ? 'approve' : 'reject',
          expectedVersion: current.warrantyClaim.version,
          reason
        })
        if (result.claim?.id !== current.warrantyClaim.id) throw new Error('Actualizá para verificar la decisión de garantía.')
      } else {
        const result = await privateRequest<{ case: { id: string } }>(`/api/support/cases/${current.id}`, 'PATCH', {
          action,
          expectedVersion: current.version,
          publicMessage: reason || undefined,
          internalNote: note || undefined,
          evidenceIds: [],
          resolutionReason: ['resolve', 'reject'].includes(action) ? reason : undefined,
          communicationFailed: false
        })
        if (result.case?.id !== current.id) throw new Error('Actualizá para verificar el seguimiento.')
      }
      setDrafts(all => ({ ...all, [selected]: emptyDraft }))
      setMessage('Seguimiento registrado y auditado.')
      await load()
    } catch (e) {
      setError(requestError(e))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return (
    <>
      <Header
        title={warranty ? 'Garantías' : 'Reclamos'}
        description="Cola real con responsable, vencimiento y cronología."
        section="Confianza y calidad"
        action={
          <Button disabled={busy} onClick={() => void load()}>
            Actualizar
          </Button>
        }
      />
      {error ? <p role="alert">{error}</p> : null}
      {loadFailed && <p role="alert">No pudimos actualizar los casos. Usá Actualizar antes de continuar.</p>}
      {!loadFailed && !busy && selected && !current && <p role="alert">El caso seleccionado no está disponible. Revisá la lista antes de elegir otro.</p>}
      {message ? <Notice success>{message}</Notice> : null}
      <div className="adm-two-col">
        <Panel title="Casos">
          <div className="adm-stack">
            {cases.map((c) => (
              <Button key={c.id} disabled={busy || loadFailed} aria-pressed={selected === c.id}
                onClick={() => { setSelected(c.id); setMessage(''); setError('') }}>
                <span>
                  {supportCategories.find(item => item.value === c.category)?.label ?? 'Consulta'} · {supportPriorityLabels[c.severity] ?? 'sin prioridad'} · {teamSupportStatusLabels[c.status] ?? 'En seguimiento'} · {c.id.slice(0, 8)}
                </span>
              </Button>
            ))}
            {!busy && !loadFailed && !selected && !cases.length ? <Notice>No hay casos en esta cola.</Notice> : null}
          </div>
        </Panel>
        {current ? (
          <Panel title={`Caso ${current.id.slice(0, 8)}`}>
            <div className="adm-stack">
              <Badge value={teamSupportStatusLabels[current.status] ?? 'En seguimiento'} />
              <p>{current.description}</p>
              <p>
                Vence:{' '}
                {current.dueAt ? date.format(new Date(current.dueAt)) : 'sin plazo'}
              </p>
              <p>
                Responsable: {current.assignedTo ? 'asignado' : 'se asignará al iniciar revisión'}
              </p>
              {current.warrantyClaim ? (
                <p>
                  Cobertura calculada:{' '}
                  {current.warrantyClaim.coverageEligible ? 'elegible' : 'no elegible'}
                  {current.warrantyClaim.coverageUntil
                    ? ` hasta ${current.warrantyClaim.coverageUntil}`
                    : ''}
                </p>
              ) : null}
              {!!allowed.length && <form key={selected} onSubmit={act} className="adm-stack">
                <Field label="Acción">
                  <select
                    name="action"
                    required
                    disabled={busy || loadFailed}
                    value={allowed.includes(draft.action) ? draft.action : ''}
                    onChange={event => change({ action: event.target.value })}
                  >
                    <option value="">Elegí una acción</option>
                    {allowed.map(action => <option key={action} value={action}>{actions[action]}</option>)}
                  </select>
                </Field>
                <Field label="Respuesta o motivo">
                  <textarea name="reason" required minLength={10} maxLength={3000} value={draft.reason}
                    disabled={busy || loadFailed} onChange={event => change({ reason: event.target.value })} />
                </Field>
                <small>La respuesta quedará visible en la consulta.</small>
                {decision ? <small>La decisión de garantía solo registra el motivo.</small> : <Field label="Nota interna">
                  <textarea name="internalNote" minLength={2} maxLength={3000} value={draft.internalNote}
                    disabled={busy || loadFailed} onChange={event => change({ internalNote: event.target.value })} />
                </Field>}
                <Button type="submit" variant="primary" disabled={busy || loadFailed || !allowed.includes(draft.action)}>
                  Guardar seguimiento
                </Button>
              </form>}
              <div>
                <strong>Cronología</strong>
                {current.events.map((e) => (
                  <p key={e.id}>
                    {date.format(new Date(e.createdAt))} · {eventLabels[e.type] ?? 'Actualización'}
                    {e.message ? ` · ${e.message}` : ''}
                    {e.internalNote ? ` · Nota interna: ${e.internalNote}` : ''}
                  </p>
                ))}
              </div>
            </div>
          </Panel>
        ) : null}
      </div>
    </>
  )
}
