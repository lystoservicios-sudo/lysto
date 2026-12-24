import type { ProfessionalLiveJob } from '@/lib/professional/live-model'
import { isExpiredAutomaticRequest } from '@/lib/jobs/visit-address'

const timeZone = 'America/Argentina/Buenos_Aires'
const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const dateFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC' })
const weekdayFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })

export const professionalToday = (time = new Date()) => dayFormatter.format(time)
export const dayLabel = (day: string) => weekdayFormatter.format(new Date(day + 'T12:00:00Z'))
export const dateLabel = (day: string) => dateFormatter.format(new Date(day + 'T12:00:00Z'))

const working = new Set(['technician_on_way', 'arrived', 'onsite_diagnosis', 'in_progress'])
const waiting = new Set(['waiting_customer_approval', 'completed_pending_customer_confirmation'])
const finished = new Set(['completed', 'cancelled_by_customer', 'cancelled_by_professional', 'cancelled_by_admin'])

export function isTemporary(job: ProfessionalLiveJob) {
  return job.contractSource === 'automatic_customer_request' && job.requestStatus === 'pending_payment' && job.status === 'confirmed'
}

export function isPastHold(job: ProfessionalLiveJob, today: string) {
  return isTemporary(job) && Boolean(job.scheduledDate && job.scheduledDate < today)
}

export function visitGroup(job: ProfessionalLiveJob, today: string) {
  if (finished.has(job.status) || isPastHold(job, today) ||
    isExpiredAutomaticRequest({ contractSource: job.contractSource, status: job.requestStatus })) return 'finished'
  return waiting.has(job.status) ? 'closing' : 'active'
}

// Sort by local visit rather than row creation. A job with no time never
// takes precedence over a visit already under way or scheduled for today.
export function visitPriority(job: ProfessionalLiveJob, today: string) {
  if (working.has(job.status)) return 0
  if (job.status === 'pending_professional_acceptance') return 1
  if (job.status === 'confirmed' && job.scheduledDate && job.scheduledDate >= today && !isTemporary(job)) return 2
  if (isTemporary(job)) return 4
  return 3
}

function sortKey(job: ProfessionalLiveJob) {
  const start = job.timeWindow.match(/(\d{1,2}):(\d{2})/)
  return (job.scheduledDate ?? '9999-12-31') + (start ? start[1].padStart(2, '0') + start[2] : '9999')
}

export function orderVisits(a: ProfessionalLiveJob, b: ProfessionalLiveJob, today: string) {
  return visitPriority(a, today) - visitPriority(b, today) || sortKey(a).localeCompare(sortKey(b))
}

export function visitHeading(job: ProfessionalLiveJob, today: string) {
  if (job.status === 'pending_professional_acceptance') return 'Propuesta para revisar'
  if (job.scheduledDate && job.scheduledDate < today) return 'Seguimiento pendiente'
  if (working.has(job.status)) return 'Trabajo actual'
  if (visitPriority(job, today) === 2) return 'Próxima visita'
  return isTemporary(job) ? 'Pendiente de pago' : 'Para revisar'
}

const steps: Record<string, [string, string]> = {
  pending_professional_acceptance: ['Por responder', 'Revisá la propuesta antes de aceptar.'],
  confirmed: ['Agendada', 'Verificá el pago antes de salir.'],
  technician_on_way: ['En camino', 'Confirmá tu llegada al estar en el domicilio.'],
  arrived: ['En el domicilio', 'Revisá el equipo e iniciá el diagnóstico.'],
  onsite_diagnosis: ['En diagnóstico', 'Completá el alcance y las fotos de la visita.'],
  waiting_customer_approval: ['En revisión', 'Consultá la respuesta del cliente.'],
  in_progress: ['En curso', 'Revisá el alcance aprobado y completá el informe al terminar.'],
  completed_pending_customer_confirmation: ['Informe enviado', 'Falta la conformidad del cliente.'],
  disputed: ['En revisión', 'Consultá el estado del caso con soporte.'],
  warranty_claim: ['Garantía en curso', 'Consultá el seguimiento del reclamo.']
}

export function visitInfo(job: ProfessionalLiveJob, today: string) {
  if (isPastHold(job, today)) return { status: 'Reserva temporal anterior', next: 'La fecha prevista ya pasó. Revisá el pago antes de coordinar otra visita.' }
  if (isTemporary(job)) return { status: 'Reserva temporal', next: 'Esperá la confirmación del pago antes de salir.' }
  if (visitGroup(job, today) === 'finished') return { status: job.statusLabel, next: '' }
  const [status, next] = steps[job.status] ?? [job.statusLabel, '']
  if (job.status === 'confirmed' && job.scheduledDate && job.scheduledDate < today)
    return { status: 'Fecha anterior', next: 'Revisá el estado del servicio y si falta coordinar otra fecha.' }
  return { status, next }
}
