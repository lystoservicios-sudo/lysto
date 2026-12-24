import Link from 'next/link'
import { CalendarDays, ChevronRight, Clock3 } from 'lucide-react'
import { requirePageSession } from '@/lib/auth/session'
import { getScheduleAvailability } from '@/lib/scheduling/service'
import { ButtonLink } from '@/components/ui/button'
import { ProPage, ProPanel } from '@/components/pro/pro-ui'
import { professionalToday, dayLabel } from '@/components/pro/professional-day'

function addUtcDays(value: string, days: number) {
  const date = new Date(value + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export default async function ProfessionalAgendaPage() {
  const session = await requirePageSession('professional')
  const from = professionalToday()
  const schedule = await getScheduleAvailability(session, {
    professionalId: session.professionalId, from, to: addUtcDays(from, 31)
  })
  const clock = new Intl.DateTimeFormat('es-AR', { timeZone: schedule.timezone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
  const expiry = new Intl.DateTimeFormat('es-AR', { timeZone: schedule.timezone, dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })
  const visits = schedule.reservations
    .filter(visit => visit.state === 'confirmed' || !visit.holdExpiresAt || Date.parse(visit.holdExpiresAt) > Date.now())
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const days = [...new Set(visits.map(visit => visit.localDate))]
  return (
    <ProPage title="Tu agenda" description="Próximos 31 días en el horario de Buenos Aires.">
      <div className="pro-two-col">
        <div className="pro-stack">
          {days.map(day => (
            <section className="pro-panel pro-day" key={day}>
              <h2 className="pro-day-label"><CalendarDays size={19} aria-hidden="true" />
                {day === from ? 'Hoy · ' : day === addUtcDays(from, 1) ? 'Mañana · ' : ''}{dayLabel(day)}
              </h2>
              {visits.filter(visit => visit.localDate === day).map(visit => (
                <Link className="pro-time-slot" key={visit.id} href={'/pro/trabajos/' + visit.jobId}>
                  <span>
                    <strong><Clock3 size={17} aria-hidden="true" />
                      {clock.format(new Date(visit.startsAt))} a {clock.format(new Date(visit.endsAt))}
                    </strong>
                    <span className="pro-status" data-tone={visit.state === 'confirmed' ? 'positive' : 'waiting'}>
                      {visit.state === 'confirmed' ? 'Visita confirmada' : 'Reserva temporal'}
                    </span>
                    {visit.state === 'hold' && visit.holdExpiresAt &&
                      <small>Vence el {expiry.format(new Date(visit.holdExpiresAt))}</small>}
                  </span>
                  <span className="pro-time-action">Ver trabajo <ChevronRight size={18} aria-hidden="true" /></span>
                </Link>
              ))}
            </section>
          ))}
          {!visits.length && <div className="pro-empty-day">
            <CalendarDays size={28} aria-hidden="true" />
            <h2>Tu agenda está libre</h2>
            <p className="pro-muted">No tenés visitas confirmadas ni reservas activas para los próximos 31 días.</p>
            <ButtonLink href="/pro/solicitudes">Ver solicitudes</ButtonLink>
          </div>}
        </div>
        <ProPanel title="Antes de salir">
          <p className="pro-muted">Una reserva temporal bloquea el horario mientras el cliente completa el pago. Esperá la confirmación antes de viajar.</p>
          <p className="pro-muted mt-3">En el detalle del trabajo podés revisar el domicilio, las indicaciones de acceso y el estado del pago.</p>
          <ButtonLink className="mt-4" href="/pro/trabajos" variant="secondary">Mis trabajos</ButtonLink>
        </ProPanel>
      </div>
    </ProPage>
  )
}
