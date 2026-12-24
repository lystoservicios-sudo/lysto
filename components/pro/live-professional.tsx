'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { ArrowRight, CalendarDays, Camera, CheckCircle2, ChevronRight, ClipboardList, Clock3,
  CreditCard, LifeBuoy, MapPin, ShieldCheck, Star, Wrench } from 'lucide-react'
import { CountTabs } from '@/components/customer/count-tabs'
import { EmptyState } from '@/components/customer/states'
import { Button, ButtonLink } from '@/components/ui/button'
import type { ProfessionalLiveJob } from '@/lib/professional/live-model'
import { ProFacts, ProPage, ProPanel, ProSearch, ProShortcut } from './pro-ui'
import { searchMatches } from './pro-model'
import { dateLabel, dayLabel, isPastHold, isTemporary, orderVisits, professionalToday, visitGroup, visitHeading, visitInfo } from './professional-day'
import { useRegistrationAccount } from './registration-payments'

const money = (value: number) => value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })
const statuses: Record<string, string> = {
  invited: 'Invitado', form_started: 'En preparación', form_submitted: 'Enviado a revisión', under_review: 'En revisión',
  rejected: 'Requiere correcciones', approved: 'Aprobado', suspended: 'Suspendido', inactive: 'Inactivo'
}

function LiveVisit({ job, today, featured = false }: { job: ProfessionalLiveJob; today: string; featured?: boolean }) {
  const { status, next } = visitInfo(job, today)
  const visitDate = !job.scheduledDate ? 'Fecha por confirmar' : featured && job.scheduledDate === today ? 'Hoy' : dateLabel(job.scheduledDate)
  const group = visitGroup(job, today)
  const tone = group === 'finished' ? 'neutral' : isTemporary(job) || group === 'closing' || job.status === 'pending_professional_acceptance'
    ? 'waiting' : job.status === 'in_progress' ? 'positive' : 'info'
  return (
    <article className="pro-visit" data-featured={featured || undefined}>
      <div className="pro-visit-top">
        {featured && <span className="pro-highlight">{visitHeading(job, today)}</span>}
        <span className="pro-status" data-tone={tone}>{status}</span>
      </div>
      <h2>{job.issueLabel}</h2>
      <div className="pro-when">
        <span><CalendarDays size={17} aria-hidden="true" />{!featured && job.scheduledDate === today ? 'Hoy · ' : ''}{visitDate}</span>
        <span><Clock3 size={17} aria-hidden="true" />{job.timeWindow}</span>
      </div>
      <p className="pro-where"><MapPin size={18} aria-hidden="true" />{job.address}</p>
      {next && <p className="pro-next">{next}</p>}
      <div className="pro-visit-footer">
        {job.finalAmount !== null && <div>
          <span className="pro-muted">{job.status === 'completed' ? 'Importe final' : 'Importe'}</span>
          <strong>{money(job.finalAmount)}</strong>
        </div>}
        <ButtonLink href={'/pro/trabajos/' + job.id} variant={featured ? 'primary' : 'secondary'}>
          Abrir trabajo <ArrowRight size={17} aria-hidden="true" />
        </ButtonLink>
      </div>
    </article>
  )
}

export function LiveProfessionalDashboard({
  name, rating, jobs, today = professionalToday(), pending = false, canChangePassword = false, hasOlderJobs = false, connection
}: {
  name: string
  rating: number | null
  jobs: ProfessionalLiveJob[]
  today?: string
  pending?: boolean
  canChangePassword?: boolean
  hasOlderJobs?: boolean
  connection?: 'actualizada' | 'cancelada'
}) {
  const greeting = name?.trim() ? 'Hola, ' + name.trim() : 'Tu jornada'
  const paymentNotice = connection && <div role="status" className="pro-return">
    <CreditCard size={20} aria-hidden="true" />
    <p>{connection === 'cancelada' ? 'Si cancelaste la vinculación, podés retomarla desde tu cuenta de cobro.'
      : 'Revisá tu cuenta de cobro para confirmar si Mercado Pago quedó vinculado.'}</p>
    <Link href={pending ? '/pro/onboarding' : '/pro/mercadopago'}>{pending ? 'Revisar postulación' : 'Verificar cuenta'} <ChevronRight size={16} aria-hidden="true" /></Link>
  </div>
  if (pending) return <ProPage title={greeting} description="Consultá el estado de tu alta profesional.">
    {paymentNotice}
    <ProPanel title="Revisión pendiente" className="pro-pending">
      <p className="pro-muted">Revisá tu documentación y las correcciones que te pidió Lysto. Podrás recibir trabajos cuando tu perfil esté habilitado.</p>
      <ButtonLink href="/pro/onboarding">Continuar mi perfil <ArrowRight size={18} aria-hidden="true" /></ButtonLink>
      {canChangePassword && <ButtonLink href="/pro/seguridad" variant="secondary">Cambiar contraseña</ButtonLink>}
    </ProPanel>
  </ProPage>
  const active = jobs.filter(job => visitGroup(job, today) === 'active').sort((a, b) => orderVisits(a, b, today))
  const awaiting = jobs.filter(job => visitGroup(job, today) === 'closing')
  const highlighted = active[0] ?? awaiting[0]
  const rest = active.slice(1, 3)
  const date = dayLabel(today)
  return (
    <ProPage title={greeting} description={date.charAt(0).toUpperCase() + date.slice(1)}>
      {paymentNotice}
      <div className="pro-two-col">
        <div className="pro-stack">
          {highlighted ? (
            <LiveVisit job={highlighted} today={today} featured />
          ) : (
            <div className="pro-empty-day">
              <CalendarDays size={28} aria-hidden="true" />
              <h2>Sin visitas activas</h2>
              <p className="pro-muted">Revisá si tenés propuestas para responder.</p>
              <ButtonLink href="/pro/solicitudes">Ver propuestas <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
              {jobs.length > 0 && <ButtonLink href="/pro/trabajos?estado=finished" variant="secondary">Ver historial</ButtonLink>}
            </div>
          )}
          {rest.length > 0 && <ProPanel title="Otros trabajos">
            {rest.map(job => <Link key={job.id} href={'/pro/trabajos/' + job.id} className="pro-compact-job">
              <span className="pro-compact-date">{job.scheduledDate ? dateLabel(job.scheduledDate) : 'A coordinar'}</span>
              <span><strong>{job.issueLabel}</strong><small>{visitInfo(job, today).status} · {job.timeWindow}</small></span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>)}
          </ProPanel>}
        </div>
        <div className="pro-stack">
          <div className="pro-summary-strip">
            <Link href="/pro/trabajos">
              <Wrench size={18} aria-hidden="true" /><strong>{active.length}</strong>
              <span>Trabajos activos</span>
            </Link>
            <Link href="/pro/perfil">
              <Star size={18} aria-hidden="true" /><strong>{rating?.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? '—'}</strong>
              <span>{rating === null ? 'Sin calificaciones' : 'Calificación'}</span>
            </Link>
          </div>
          {hasOlderJobs && <p className="pro-muted">Resumen de los últimos {jobs.length} trabajos. Consultá la agenda para ver todas las visitas previstas.</p>}
          <ProPanel title="Organizá tu jornada">
            {awaiting.length > 0 && <ProShortcut href="/pro/trabajos?estado=closing" title="Por confirmar"
              description={awaiting.length === 1 ? 'Un servicio espera respuesta del cliente.' : awaiting.length + ' servicios esperan respuesta del cliente.'} icon={<CheckCircle2 size={21} />} />}
            <ProShortcut href="/pro/agenda" title="Mi agenda" description="Fechas y reservas de los próximos 31 días." icon={<CalendarDays size={21} />} />
            <ProShortcut href="/pro/solicitudes" title="Propuestas" description="Revisá las solicitudes que recibiste." icon={<ClipboardList size={21} />} />
            <ProShortcut href="/pro/soporte" title="Soporte" description="Creá una consulta o revisá las respuestas." icon={<LifeBuoy size={21} />} />
          </ProPanel>
        </div>
      </div>
    </ProPage>
  )
}

export function LiveProfessionalJobs({ jobs, today = professionalToday(), initialFilter, nextCursor, previousPage }: {
  jobs: ProfessionalLiveJob[]
  today?: string
  initialFilter?: string
  nextCursor?: string | null
  previousPage?: boolean
}) {
  const [filter, setFilter] = useState(() => {
    if (initialFilter === 'active' || initialFilter === 'closing' || initialFilter === 'finished') return initialFilter
    return jobs.some(job => isPastHold(job, today)) && jobs.every(job => visitGroup(job, today) === 'finished') ? 'finished' : 'active'
  })
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const result = jobs.filter(job => visitGroup(job, today) === filter &&
      searchMatches(query, job.issueLabel, job.address, job.id, job.timeWindow, job.scheduledDate ? dateLabel(job.scheduledDate) : ''))
    return filter === 'active' ? result.sort((a, b) => orderVisits(a, b, today)) : result
  }, [filter, jobs, query, today])
  const tabs = (['active', 'closing', 'finished'] as const).map(id => ({
    id, label: id === 'active' ? 'Activos' : id === 'closing' ? 'Por confirmar' : 'Finalizados',
    count: jobs.filter(job => visitGroup(job, today) === id).length
  }))
  const populated = tabs.find(tab => tab.count > 0 && tab.id !== filter)
  function switchFilter(next: string) {
    setFilter(next)
    const url = new URL(window.location.href)
    if (url.pathname === '/pro/trabajos') {
      url.searchParams.set('estado', next)
      window.history.replaceState(window.history.state, '', url.pathname + url.search)
    }
  }
  return (
    <ProPage title="Mis trabajos" description={previousPage || nextCursor ? 'Buscá por dirección, servicio o fecha en esta página.' : 'Buscá por dirección, servicio o fecha.'}>
      <div className="pro-toolbar">
        <CountTabs className="pro-job-tabs" label="Estado de trabajos" panelId="jobs-panel" value={filter} onValueChange={switchFilter} items={tabs} />
        <ProSearch label="Buscar trabajos" value={query} onChange={setQuery} />
      </div>
      <div id="jobs-panel" role="tabpanel" aria-labelledby={'tab-' + filter} className="pro-job-results">
        {visible.map(job => <LiveVisit key={job.id} job={job} today={today} />)}
        {!visible.length && <EmptyState
          title="No hay trabajos en este estado"
          description={query.trim() ? 'No encontramos coincidencias. Revisá la búsqueda o cambiá de estado.'
            : populated ? 'Tus otros trabajos están en las demás secciones.' : 'Cuando recibas una asignación, vas a encontrarla acá.'}
          action={query.trim() ? <Button variant="secondary" onClick={() => setQuery('')}>Limpiar búsqueda</Button>
            : populated ? <Button variant="secondary" onClick={() => switchFilter(populated.id)}>Ver {populated.label.toLowerCase()}</Button>
            : <ButtonLink variant="secondary" href="/pro/solicitudes">Ver propuestas</ButtonLink>}
        />}
      </div>
      {(previousPage || nextCursor) && <div className="pro-list-pages">
        {previousPage && <ButtonLink variant="secondary" href={'/pro/trabajos?estado=' + filter}>Volver a los más recientes</ButtonLink>}
        {nextCursor && <ButtonLink variant="secondary" href={'/pro/trabajos?estado=' + filter + '&cursor=' + encodeURIComponent(nextCursor)}>Ver trabajos anteriores</ButtonLink>}
      </div>}
    </ProPage>
  )
}

function PayoutLink({ professionalId }: { professionalId: string }) {
  const { loading, account, error, refresh } = useRegistrationAccount(professionalId)
  const linked = account?.configured && account.linked && account.mode !== 'test'
  return <ProPanel title="Cuenta de cobro" className="pro-pending">
    <p className="pro-muted" role="status">{loading ? 'Consultando Mercado Pago…'
      : error || (account?.mode === 'test' ? 'Conexión de prueba. No permite cobros reales.'
        : linked ? 'Tu cuenta de Mercado Pago está vinculada.'
        : account?.configured ? 'Vinculá tu cuenta para recibir pagos.' : 'La vinculación no está disponible en este momento.')}</p>
    {error && <Button variant="secondary" onClick={() => void refresh()}>Volver a consultar</Button>}
    <ButtonLink href="/pro/mercadopago" variant="secondary"><CreditCard size={18} aria-hidden="true" />
      {!loading && !error && account?.configured && account.mode !== 'test' ? linked ? 'Ver o renovar vinculación' : 'Vincular Mercado Pago' : 'Ver cuenta de cobro'}
    </ButtonLink>
  </ProPanel>
}

export function LiveProfessionalProfile({ profile, canChangePassword = false }: {
  profile: {
    id: string
    first_name: string
    last_name: string
    email: string
    phone: string | null
    avatar_url: string | null
    status: string
    rating_avg: number | null
    jobs_completed: number
    years_experience: number
    acceptance_rate: number
    base_location: string | null
    has_mobility: boolean
    mobility_type: string | null
    license_number: string | null
    license_expires_at: string | null
    bio: string | null
  }
  canChangePassword?: boolean
}) {
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarMessage, setAvatarMessage] = useState('')
  const [avatarBusy, setAvatarBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function uploadAvatar() {
    if (!avatarFile || avatarBusy) return
    setAvatarBusy(true); setAvatarMessage('')
    try {
      const response = await fetch('/api/professional/onboarding/avatar', {
        method: 'POST', headers: { 'Content-Type': avatarFile.type }, body: avatarFile,
        signal: AbortSignal.timeout(30000)
      })
      if (!response.ok) { setAvatarMessage('No pudimos guardar la foto. Usá JPG, PNG o WebP de hasta 2 MB.'); return }
      const saved: { avatarUrl: string } = await response.json()
      if (!saved.avatarUrl) throw new Error()
      setAvatarUrl(saved.avatarUrl); setAvatarFile(null); setAvatarMessage('Foto de perfil guardada.')
      if (input.current) input.current.value = ''
    } catch { setAvatarMessage('No pudimos confirmar la carga. Revisá tu conexión y volvé a intentar.') }
    finally { setAvatarBusy(false) }
  }
  return <ProPage title="Mi perfil" description="Tus datos, tu cuenta de cobro y tu habilitación." back={{ href: '/pro/mas', label: 'Más' }}>
    <div className="pro-two-col pro-profile">
      <div className="pro-stack">
        <section className="pro-panel">
          <div className="pro-identity">
            {avatarUrl ? <Image unoptimized src={avatarUrl} alt="Mi foto de perfil" width={76} height={76} onError={() => setAvatarUrl(null)} />
              : <span className="pro-avatar" aria-hidden="true">{profile.first_name?.[0]}{profile.last_name?.[0]}</span>}
            <div><h2>{profile.first_name} {profile.last_name}</h2>
              <span className="pro-status" data-tone={profile.status === 'approved' ? 'positive' : 'info'}>{statuses[profile.status] ?? 'En revisión'}</span>
            </div>
          </div>
          <div className="pro-photo">
            <label><Camera size={18} aria-hidden="true" />Cambiar foto
              <input type="file" ref={input} accept="image/jpeg,image/png,image/webp" disabled={avatarBusy}
                onChange={event => { setAvatarFile(event.target.files?.[0] ?? null); setAvatarMessage('') }} />
            </label>
            {avatarFile && <><p>{avatarFile.name}</p>
              <Button disabled={avatarBusy} onClick={() => void uploadAvatar()}>{avatarBusy ? 'Guardando…' : 'Guardar foto'}</Button></>}
            {avatarMessage && <p role="status">{avatarMessage}</p>}
            <small>La foto es pública. No subas tu DNI ni matrícula. JPG, PNG o WebP de hasta 2 MB.</small>
          </div>
          <ProFacts items={[{ label: 'Correo electrónico', value: profile.email }, { label: 'Teléfono', value: profile.phone ?? 'No informado' }]} />
          {canChangePassword && <ProShortcut href="/pro/seguridad" title="Cambiar contraseña" description="Administrá el acceso a tu cuenta." icon={<ShieldCheck size={21} />} />}
        </section>
        <PayoutLink professionalId={profile.id} />
      </div>
      <div className="pro-stack">
        <ProPanel title="Tu actividad">
          <ProFacts items={[
            { label: 'Calificación', value: profile.rating_avg?.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? 'Sin calificaciones' },
            { label: 'Trabajos completados', value: profile.jobs_completed },
            { label: 'Experiencia', value: profile.years_experience + (profile.years_experience === 1 ? ' año' : ' años') },
            { label: 'Aceptación', value: Math.round(profile.acceptance_rate * 100) + '%' },
            { label: 'Zona base', value: profile.base_location ?? 'No informada' },
            { label: 'Movilidad', value: profile.has_mobility ? (profile.mobility_type ?? 'Sí') : 'No' }
          ]} />
        </ProPanel>
        <ProPanel title="Documentación">
          <ProFacts items={[
            { label: 'Matrícula', value: profile.license_number ?? 'No registrada' },
            { label: 'Vencimiento', value: profile.license_expires_at ? dateLabel(profile.license_expires_at.slice(0, 10)) : 'No informado' }
          ]} />
          <ProShortcut href="/pro/onboarding" title="Ver expediente" description="Revisá los documentos enviados." icon={<ClipboardList size={21} />} />
          <ProShortcut href="/pro/soporte" title="Solicitar actualización" description="Pedí ayuda si cambió o venció un dato." icon={<LifeBuoy size={21} />} />
        </ProPanel>
      </div>
    </div>
  </ProPage>
}
