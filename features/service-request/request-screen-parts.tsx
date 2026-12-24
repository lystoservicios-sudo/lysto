'use client'

import Image from 'next/image'
import { AirVent, CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Droplets, FileImage, Info, Power, Route, Settings, Snowflake, Sun, Trash2, Volume2, Wrench, type LucideIcon } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { MediaUploader, type SavedPhoto } from '@/components/customer/media-uploader'
import { AIR_CONDITIONING_ISSUES } from '@/lib/domain/constants'
import { generateDiagnosis } from '@/lib/diagnosis/rules'
import type { ServiceIssueSlug, TimeSince } from '@/lib/domain/types'
import type { RequestEquipment } from './request-context'
import type { RequestEquipmentAnswers, RequestDetails, RequestRepairIssue, RequestSchedulePreference } from './request-draft'
import { futureVisitDays, type RequestPreview, type RetainedRequestPhoto } from './request-flow-client'
import { getCustomerVisitWindows } from '@/lib/scheduling/customer-visit'
import styles from './request-screens.module.css'

export const extraBudgetDisclosure = 'Si durante la visita se detectan otros problemas o hacen falta repuestos, el profesional te presentará un presupuesto adicional para que lo revises antes de decidir.'
const icons: Record<string, LucideIcon> = { no_enfria: Snowflake, pierde_agua: Droplets, hace_ruido: Volume2, no_enciende: Power, no_funciona_calor: Sun }
const times: [TimeSince, string][] = [['today', 'Hoy'], ['days', 'Hace días'], ['weeks', 'Hace semanas'], ['months', 'Hace meses']]
const symptomQuestions: Partial<Record<RequestRepairIssue, { title: string; options: [string, string][] }>> = {
  pierde_agua: { title: '¿Cuándo pierde agua?', options: [['while_on', 'Cuando está encendido'], ['also_when_off', 'También cuando está apagado'], ['unknown', 'No lo sé']] },
  no_enfria: { title: '¿Sale aire del equipo?', options: [['air_but_not_cold', 'Sale aire, pero no frío'], ['no_air', 'Casi no sale aire'], ['unknown', 'No lo sé']] },
  hace_ruido: { title: '¿Dónde notás el ruido?', options: [['indoor', 'En la unidad interior'], ['outdoor', 'En la unidad exterior'], ['unknown', 'No lo sé']] },
  no_enciende: { title: '¿El equipo muestra alguna señal?', options: [['lights', 'Se enciende alguna luz'], ['no_signal', 'No responde'], ['unknown', 'No lo sé']] },
  no_funciona_calor: { title: '¿Funciona en modo frío?', options: [['cooling_works', 'Sí, enfría'], ['cooling_fails', 'Tampoco enfría'], ['unknown', 'No lo sé']] }
}
export function radioKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
  const radios = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')].filter(r => !r.disabled)
  const index = radios.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1 : (index + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) + radios.length) % radios.length
  radios[next]?.focus(); radios[next]?.click()
}
export function Choices({ label, children, days = false }: { label: string; children: ReactNode; days?: boolean }) {
  return <div role="radiogroup" aria-label={label} onKeyDown={radioKeys} className={`${styles.group} ${days ? styles.days : ''}`}>{children}</div>
}
export function Choice({ selected, children, onClick, disabled = false }: { selected: boolean; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" role="radio" aria-checked={selected} disabled={disabled} className={styles.choice} onClick={onClick}>{children}</button>
}
export function ScreenHeading({ title, description }: { title: string; description?: string }) {
  return <div><h1 className={styles.title}>{title}</h1>{description && <p className={styles.lead}>{description}</p>}</div>
}
export function equipmentDescription(equipment: RequestEquipment | null) {
  if (!equipment) return 'Completaremos sus datos dentro del pedido.'
  const technology = equipment.technology === 'unknown' ? null : equipment.technology === 'inverter' ? 'Inverter' : 'Convencional'
  const kind = ({ split: 'Split', window: 'De ventana', floor_ceiling: 'Piso / techo', central: 'Central' } as Record<string, string>)[equipment.equipmentType ?? ''] ?? null
  return [kind, technology, equipment.capacity ? `${equipment.capacity.toLocaleString('es-AR')} frigorías` : null].filter(Boolean).join(' · ') || 'Datos del equipo por completar'
}
export function airAsset(issue: RequestRepairIssue | null, equipment?: RequestEquipment | null) {
  const split = !equipment || ['split', 'inverter', 'on_off'].includes(equipment.equipmentType ?? '')
  return `/images/service-request/air-${split && issue && issue !== 'unknown' ? issue.replaceAll('_', '-') : 'neutral'}.webp`
}
export function EquipmentRow({ equipment, issueLabel }: { equipment: RequestEquipment | null; issueLabel?: string }) {
  return <div className={styles.equipmentRow}><Image src="/images/service-request/air-neutral.webp" alt="" width={1536} height={1024} /><div><strong>{equipment?.nickname ?? 'Otro aire'}{issueLabel ? ` · ${issueLabel}` : ''}</strong><p className={styles.muted}>{equipmentDescription(equipment)}</p></div></div>
}
export function IssueScreen({ equipment, equipmentList, answers, onEquipment, onIssue, onPurpose, imageRef }: { equipment: RequestEquipment | null; equipmentList: RequestEquipment[]; answers: RequestEquipmentAnswers; onEquipment: (id: string | null) => void; onIssue: (issue: RequestRepairIssue) => void; onPurpose: (purpose: 'repair' | 'maintenance' | 'installation') => void; imageRef?: RefObject<HTMLImageElement | null> }) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const index = equipmentList.findIndex(e => e.id === equipment?.id)
  const multiple = equipmentList.length > 1 && index >= 0
  const move = (direction: number) => onEquipment(equipmentList[(index + direction + equipmentList.length) % equipmentList.length]?.id ?? null)
  const selected = AIR_CONDITIONING_ISSUES.find(i => i.slug === answers.issue)
  return <>
    <ScreenHeading title="¿Qué está pasando con tu aire?" description="Elegí lo que mejor describe el problema." />
    <div className={styles.equipmentPicker}>
    <div className={`${styles.hero} ${multiple ? '' : styles.heroSingle}`} aria-label="Equipos guardados" onTouchStart={e => { const t = e.touches[0]; if (t) start.current = { x: t.clientX, y: t.clientY } }} onTouchEnd={e => { const t = e.changedTouches[0]; const initial = start.current; start.current = null; if (t && initial && multiple && Math.abs(t.clientX - initial.x) > 48 && Math.abs(t.clientX - initial.x) > Math.abs(t.clientY - initial.y)) move(t.clientX < initial.x ? 1 : -1) }}>
      {multiple && <button className={styles.heroArrow} aria-label="Aire anterior" onClick={() => move(-1)}><ChevronLeft size={24} aria-hidden /></button>}
      <Image ref={imageRef} key={`${equipment?.id ?? 'new'}:${answers.issue ?? answers.purpose}`} className={styles.heroImage} src={airAsset(answers.issue, equipment)} width={1536} height={1024} alt={`Representación orientativa del aire${equipment ? ` ${equipment.nickname}` : ''}, no un diagnóstico`} priority />
      {multiple && <button className={styles.heroArrow} aria-label="Siguiente aire" onClick={() => move(1)}><ChevronRight size={24} aria-hidden /></button>}
    </div>
    <div className={styles.airCaption}><h2 className={styles.airName}>{equipment?.nickname ?? 'Otro aire o equipo nuevo'}</h2><p className={styles.muted}>{equipmentDescription(equipment)}</p>
      {multiple && equipmentList.length <= 4 && <div className={styles.dots}>{equipmentList.map((e, i) => <button key={e.id} aria-label={`Elegir ${e.nickname}`} aria-current={i === index ? 'true' : undefined} onClick={() => onEquipment(e.id)} />)}</div>}
      {multiple && equipmentList.length > 4 && <select aria-label="Cambiar de aire" value={equipment?.id} onChange={event => onEquipment(event.target.value)}>{equipmentList.map(item => <option key={item.id} value={item.id}>{item.nickname}</option>)}</select>}
      {equipment && <button className={styles.textButton} onClick={() => onEquipment(null)}>Otro aire o equipo nuevo</button>}
      {!equipment && equipmentList.length > 0 && <button className={styles.textButton} onClick={() => onEquipment(equipmentList[0].id)}>Usar un aire guardado</button>}
    </div>
    </div>
    <p className={styles.caption}>{equipment && !['split', 'inverter', 'on_off'].includes(equipment.equipmentType ?? '') ? 'Ilustración genérica del aire, no de su modelo.' : 'Ilustración del síntoma, no un diagnóstico.'}</p>
    <div role="radiogroup" aria-label="Problema del equipo" onKeyDown={radioKeys}>
      <div className={styles.symptoms}>{AIR_CONDITIONING_ISSUES.filter(i => !['instalacion', 'mantenimiento'].includes(i.slug)).map(item => { const Icon = icons[item.slug]; return <button type="button" role="radio" aria-checked={answers.purpose === 'repair' && answers.issue === item.slug} className={styles.symptom} key={item.slug} onClick={() => onIssue(item.slug as RequestRepairIssue)}><Icon size={23} strokeWidth={1.7} aria-hidden /><span>{item.title}</span></button> })}
        <button type="button" role="radio" aria-checked={answers.purpose === 'repair' && answers.issue === 'unknown'} className={styles.symptom} onClick={() => onIssue('unknown')}><CircleHelp size={23} strokeWidth={1.7} aria-hidden /><span>No sé qué le pasa</span></button>
      </div>
      {selected && answers.purpose === 'repair' && <div className={styles.issueInfo}><h2>{selected.title}</h2><p className={styles.muted}>{selected.description}</p></div>}
    </div>
    <section className={styles.section}><h2 className={styles.sectionTitle}>Otros servicios</h2><div className={styles.planned} role="radiogroup" aria-label="Otros servicios" onKeyDown={radioKeys}><button role="radio" aria-checked={answers.purpose === 'installation'} onClick={() => onPurpose('installation')}><Wrench size={21} aria-hidden />Instalación<ChevronRight size={17} aria-hidden /></button><button role="radio" aria-checked={answers.purpose === 'maintenance'} onClick={() => onPurpose('maintenance')}><Settings size={21} aria-hidden />Mantenimiento<ChevronRight size={17} aria-hidden /></button></div></section>
  </>
}
export function DetailsScreen({ equipment, answers, onDetails, characteristics, onCharacteristics, files, savedPhotos, retainedPhotos, onRemoveRetained, onFiles, onSaved, onUploadBusy, mediaKey, customerId }: { equipment: RequestEquipment | null; answers: RequestEquipmentAnswers; onDetails: (details: RequestDetails) => void; characteristics: RequestEquipmentAnswers['characteristics']; onCharacteristics: (value: NonNullable<RequestEquipmentAnswers['characteristics']>) => void; files: File[]; savedPhotos: SavedPhoto[]; retainedPhotos: RetainedRequestPhoto[]; onRemoveRetained: (id: string) => void; onFiles: (files: File[]) => void; onSaved: (photos: SavedPhoto[]) => void; onUploadBusy: (busy: boolean) => void; mediaKey: string; customerId: string }) {
  const details = answers.details
  const capacity = characteristics ? characteristics.capacity : equipment?.capacity ?? null
  const technology = characteristics ? characteristics.technology : equipment?.technology ?? 'unknown'
  return <><ScreenHeading title="Contanos un poco más" description={answers.purpose === 'repair' ? 'Solo necesitamos los detalles del problema.' : 'Estos datos ayudan a preparar el servicio.'} /><EquipmentRow equipment={equipment} />
    {details.kind === 'repair' && <section><h2 className={styles.sectionTitle}>¿Desde cuándo pasa?</h2><Choices label="Antigüedad del problema">{times.map(([value, label]) => <Choice key={value} selected={details.timeSince === value} onClick={() => onDetails({ ...details, timeSince: value })}>{label}</Choice>)}</Choices>{answers.issue && symptomQuestions[answers.issue] && <section className={styles.section}><h2 className={styles.sectionTitle}>{symptomQuestions[answers.issue]!.title}</h2><Choices label="Contexto del síntoma">{symptomQuestions[answers.issue]!.options.map(([value, label]) => <Choice key={value} selected={details.symptomContext === value} onClick={() => onDetails({ ...details, symptomContext: value })}>{label}</Choice>)}</Choices></section>}<section className={styles.section}><h2 className={styles.sectionTitle}>¿Con qué frecuencia pasa? <span className={styles.small}>(Opcional)</span></h2><Choices label="Frecuencia del problema">{([['constant', 'Siempre'], ['intermittent', 'A veces'], ['unknown', 'No lo sé']] as const).map(([value, label]) => <Choice key={value} selected={details.frequency === value} onClick={() => onDetails({ ...details, frequency: value })}>{label}</Choice>)}</Choices></section></section>}
    {details.kind === 'maintenance' && <section><h2 className={styles.sectionTitle}>¿Cuándo fue el último mantenimiento?</h2><Choices label="Último mantenimiento">{([['never', 'Nunca'], ['under_6_months', 'Hace menos de 6 meses'], ['6_to_12_months', 'Hace 6 a 12 meses'], ['over_1_year', 'Hace más de un año'], ['unknown', 'No lo sé']] as const).map(([value, label]) => <Choice key={value} selected={details.lastMaintenance === value} onClick={() => onDetails({ ...details, lastMaintenance: value })}>{label}</Choice>)}</Choices></section>}
    {details.kind === 'installation' && <section><h2 className={styles.sectionTitle}>¿Qué instalación necesitás?</h2><Choices label="Tipo de instalación">{([['new', 'Instalación nueva'], ['relocation', 'Reinstalación o traslado'], ['unknown', 'Necesito orientación']] as const).map(([value, label]) => <Choice key={value} selected={details.installationType === value} onClick={() => onDetails({ ...details, installationType: value })}>{label}</Choice>)}</Choices></section>}
    <section className={styles.section}><div className={styles.field}><label htmlFor="request-description">¿Querés agregar algo? <span className={styles.muted}>(Opcional)</span></label><textarea id="request-description" maxLength={500} rows={3} value={details.description} onChange={e => onDetails({ ...details, description: e.target.value })} placeholder="Por ejemplo, en qué momento lo notás." /><span className={styles.count}>{details.description.length}/500</span></div></section>
    <section className={styles.section}>{retainedPhotos.length > 0 && <ul aria-label="Fotos guardadas del borrador">{retainedPhotos.map(photo => <li className={styles.summaryRow} key={photo.intentId}><FileImage size={20} aria-hidden /><div><p>{photo.name}</p><p className={styles.small}>Guardada de forma privada en tu borrador</p></div><button className={styles.textButton} aria-label={`Quitar foto guardada ${photo.name}`} onClick={() => onRemoveRetained(photo.intentId)}><Trash2 size={17} aria-hidden /></button></li>)}</ul>}{retainedPhotos.length < 5 && <MediaUploader autoUpload existingPhotoIntentId={retainedPhotos[0]?.intentId} customerId={customerId} key={mediaKey} maxFiles={5 - retainedPhotos.length} files={files} savedPhotos={savedPhotos} onFilesChange={onFiles} onSavedPhotosChange={onSaved} onBusyChange={onUploadBusy} />}<p className={styles.small}>Opcional. Podés continuar sin fotos.</p></section>
    {(capacity === null || technology === 'unknown') && <p role="status" className={styles.status}>Para calcular el precio y habilitar el pago, completá la capacidad y la tecnología del aire. Podés encontrarlas en la etiqueta del equipo; si no las conocés, el presupuesto necesitará revisión.</p>}
    <details className={styles.section} open={!equipment?.capacity || equipment?.technology === 'unknown' || capacity === null || technology === 'unknown'}><summary className={styles.textButton}>Revisar los datos del equipo</summary><p className={styles.small}>Son datos declarados para este pedido; no modifican tu ficha de Hogar.</p><div className={styles.group}><div className={styles.field}><label htmlFor="request-capacity">Capacidad del aire (frigorías/h)</label><input id="request-capacity" type="number" min={1000} max={30000} placeholder="No lo sé" value={capacity ?? ''} onChange={e => onCharacteristics({ capacity: e.target.value === '' ? null : Number(e.target.value), technology })} /></div><div className={styles.field}><label htmlFor="request-technology">Tecnología del equipo</label><select id="request-technology" value={technology} onChange={e => onCharacteristics({ capacity, technology: e.target.value as 'conventional' | 'inverter' | 'unknown' })}><option value="unknown">No lo sé</option><option value="inverter">Inverter</option><option value="conventional">Convencional</option></select></div></div>{(capacity ?? 0) > 18000 && <p className={styles.status}>Este equipo necesita una revisión de su capacidad antes de ofrecer un precio.</p>}</details>
  </>
}
export function OrientationScreen({ equipment, answers, onCorrect }: { equipment: RequestEquipment | null; answers: RequestEquipmentAnswers; onCorrect: () => void }) {
  const issue: ServiceIssueSlug | null = answers.purpose === 'maintenance' ? 'mantenimiento' : answers.purpose === 'installation' ? 'instalacion' : answers.issue === 'unknown' ? null : answers.issue
  const planned = issue === 'mantenimiento' || issue === 'instalacion'
  const diagnosis = issue ? generateDiagnosis({ issue, timeSince: answers.details.kind === 'repair' ? answers.details.timeSince ?? 'days' : 'days' }) : null
  const items = planned ? (issue === 'instalacion' ? [['Ubicación y soporte del equipo', 'Revisión del espacio y de los soportes necesarios.'], ['Conexión eléctrica', 'Verificación de la alimentación del equipo.'], ['Recorrido y materiales', 'Evaluación del acceso y la distancia de las cañerías.'], ['Salida de agua', 'Revisión del recorrido y la pendiente del desagüe.']] : [['Filtros', 'Revisión y limpieza según el estado del equipo.'], ['Unidad interior', 'Revisión y limpieza del evaporador.'], ['Desagüe', 'Revisión de la salida de agua.'], ['Funcionamiento general', 'Control de temperatura y rendimiento.']]) : diagnosis?.causes.map(c => [c.label, c.customerHint]) ?? [['Funcionamiento del equipo', 'Revisaremos el síntoma que nos cuentes y el estado del aire.'], ['Conexiones y acceso', 'El profesional comprobará las condiciones del equipo durante la visita.']]
  return <><ScreenHeading title={planned || !issue ? 'Qué vamos a revisar' : 'Qué puede estar pasando'} description="El diagnóstico se confirma durante la visita." /><EquipmentRow equipment={equipment} /><ul className={styles.reviewList} aria-label={planned || !issue ? 'Revisión del servicio' : 'Posibles causas'}>{items.map(([title, description], index) => { const Icon = [Droplets, AirVent, Wrench, Snowflake][index % 4]; return <li key={title}><Icon size={24} strokeWidth={1.6} aria-hidden /><div><h3>{title}</h3><p>{description}</p></div></li> })}</ul><div className={styles.note}><Info size={20} aria-hidden /><div><strong>Antes de realizar el trabajo</strong><p>{planned ? 'El profesional confirmará el alcance y los materiales necesarios antes de realizar el trabajo.' : 'El técnico confirmará qué está pasando antes de indicarte la solución.'}</p><p>{extraBudgetDisclosure}</p></div></div><button className={styles.textButton} onClick={onCorrect}>Corregir lo que conté</button></>
}
export function ScheduleScreen({ equipment, value, onChange, address, onAddress, now }: { equipment: RequestEquipment | null; value: RequestSchedulePreference | null; onChange: (value: RequestSchedulePreference | null) => void; address: string; onAddress: () => void; now: Date }) {
  const days = futureVisitDays(now)
  const preferredDate = value?.preferredDate ?? ''
  const preferredTimeWindow = value?.preferredTimeWindow ?? ''
  const availableWindows = getCustomerVisitWindows(preferredDate, now)
  const custom = !!preferredDate && !days.some(day => day.value === preferredDate)
  const [customDate, setCustomDate] = useLocalCustomDate(custom)
  function selectDate(date: string) {
    const keepWindow = getCustomerVisitWindows(date, now).some(time => time === preferredTimeWindow)
    onChange({ preferredDate: date, preferredTimeWindow: keepWindow ? preferredTimeWindow : '', urgency: value?.urgency ?? 'flexible' })
  }
  return <>
    <ScreenHeading title="¿Cuándo podrías recibirnos?" description="Elegí tu día y franja preferidos." />
    <EquipmentRow equipment={equipment} />
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Elegí un día</h2>
      <Choices label="Día preferido" days>
        {days.map(day => <Choice key={day.value} selected={!customDate && preferredDate === day.value} onClick={() => { setCustomDate(false); selectDate(day.value) }}>{day.label}</Choice>)}
        <Choice selected={customDate} onClick={() => { setCustomDate(true); selectDate('') }}><CalendarDays size={21} aria-hidden />Otra fecha</Choice>
      </Choices>
      {customDate && <div className={styles.field}>
        <label htmlFor="request-date">Fecha de visita</label>
        <input id="request-date" type="date" min={days[0].value} value={availableWindows.length ? preferredDate : ''} onChange={event => selectDate(event.target.value)} />
      </div>}
    </section>
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Franja preferida</h2>
      <Choices label="Franja horaria">{availableWindows.map(time => <Choice key={time} selected={preferredTimeWindow === time} onClick={() => onChange({ preferredDate, preferredTimeWindow: time, urgency: value?.urgency ?? 'flexible' })}>{time}</Choice>)}</Choices>
    </section>
    <div className={styles.note}><CalendarDays size={21} aria-hidden /><div><strong>Es una preferencia, no un turno confirmado.</strong><p>La disponibilidad se comprueba antes de habilitar el pago.</p></div></div>
    <div className={styles.summaryRow}><div><p className={styles.small}>Dirección de visita</p><p>{address}</p></div><button className={styles.textButton} onClick={onAddress}>Cambiar</button></div>
  </>
}
// Custom-date UI state is local; the selected date remains in the actor/equipment draft.
function useLocalCustomDate(initial: boolean) { return useState(initial) }
export function ReviewScreen({ equipment, answers, homeRoom, address, preview, busy, onEdit, onRetry, verifiedPhotos = 0, pendingPhotos = 0 }: { equipment: RequestEquipment | null; answers: RequestEquipmentAnswers; homeRoom: string; address: string; preview: RequestPreview | null; busy: boolean; onEdit: (step: 'issue' | 'location' | 'details' | 'schedule') => void; onRetry: () => void; verifiedPhotos?: number; pendingPhotos?: number }) {
  const issueLabel = answers.purpose === 'maintenance' ? 'Mantenimiento' : answers.purpose === 'installation' ? 'Instalación' : AIR_CONDITIONING_ISSUES.find(i => i.slug === answers.issue)?.title ?? 'No sé qué le pasa'
  const details = answers.details
  const timing = details.kind === 'repair' ? times.find(t => t[0] === details.timeSince)?.[1] : details.kind === 'maintenance' ? 'Mantenimiento preventivo' : 'Instalación del equipo'
  const contextLabel = details.kind === 'repair' && answers.issue ? symptomQuestions[answers.issue]?.options.find(([value]) => value === details.symptomContext)?.[1] : null
  const frequency = details.kind === 'repair' && details.frequency ? { constant: 'Siempre', intermittent: 'A veces', unknown: 'Frecuencia: No lo sé' }[details.frequency] : null
  const maintenance = details.kind === 'maintenance' && details.lastMaintenance ? { never: 'Nunca recibió mantenimiento', under_6_months: 'Último mantenimiento: hace menos de 6 meses', '6_to_12_months': 'Último mantenimiento: hace 6 a 12 meses', over_1_year: 'Último mantenimiento: hace más de un año', unknown: 'Último mantenimiento: No lo sé' }[details.lastMaintenance] : null
  const installation = details.kind === 'installation' && details.installationType ? { new: 'Instalación nueva', relocation: 'Reinstalación o traslado', unknown: 'Necesito orientación para instalarlo' }[details.installationType] : null
  const capacity = answers.characteristics ? answers.characteristics.capacity : equipment?.capacity ?? null
  const technology = answers.characteristics ? answers.characteristics.technology : equipment?.technology ?? 'unknown'
  const characteristics = `Capacidad: ${capacity === null ? 'No sé' : `${capacity.toLocaleString('es-AR')} frigorías`} · Tecnología: ${technology === 'unknown' ? 'No sé' : technology === 'inverter' ? 'Inverter' : 'Convencional'}`
  const title = answers.purpose === 'maintenance' ? 'Mantenimiento de aire acondicionado'
    : answers.purpose === 'installation' ? 'Instalación de aire acondicionado'
    : 'Reparación de aire acondicionado'
  const scope = preview?.scope ?? preview?.quote?.scope ?? (preview?.quote ? issueLabel : undefined)

  return <>
    <p className={styles.quoteEyebrow}>Tu presupuesto</p>
    <ScreenHeading title={title} />
    <div aria-busy={busy}>
      {preview?.status === 'ready' && scope ? <>
        <section className={styles.quoteIncludes} aria-labelledby="quote-includes-heading">
          <h2 className={styles.sectionTitle} id="quote-includes-heading">Qué incluye</h2>
          <ul className={styles.quoteItems}>
            <li>
              <span className={styles.quoteServiceIcon}><Snowflake size={23} aria-hidden /></span>
              <div><strong>{scope.replace(/\s*\(mano de obra\)$/i, '')}</strong><p>Mano de obra del servicio</p></div>
            </li>
            <li><Route size={23} aria-hidden /><strong>Traslado de ida y vuelta</strong></li>
            <li><CalendarCheck size={23} aria-hidden /><strong>Coordinación del servicio</strong></li>
          </ul>
        </section>
        <aside className={styles.quoteNote}>
          <p><strong>Si surge un imprevisto, te avisamos y cotizamos cualquier adicional antes de avanzar.</strong></p>
          <p>Por ejemplo, un repuesto, otra falla o un acceso complicado.</p>
        </aside>
      </> : <>
        <p role="status" className={styles.status}>{busy ? 'Calculando el presupuesto…' : 'El precio todavía no está confirmado.'}</p>
        {scope && <p className={styles.muted}>{scope}</p>}
        {!busy && <p className={styles.muted}>{extraBudgetDisclosure}</p>}
      </>}
    </div>
    {preview?.message && <p role="status" className={styles.status}>{preview.message}</p>}
    {preview?.status !== 'ready' && !busy && (preview?.reason === 'equipment_unknown'
      ? <button className={styles.textButton} onClick={() => onEdit('details')}>Completar datos del equipo</button>
      : ['no_available_professional', 'professional_unavailable', 'booking_notice_required'].includes(preview?.reason ?? '')
        ? <button className={styles.textButton} onClick={() => onEdit('schedule')}>Elegir otro horario</button>
        : <button className={styles.textButton} onClick={onRetry}>Volver a comprobar el presupuesto</button>)}
    <details className={styles.visitDetails}>
      <summary>Datos de la visita</summary>
      <dl>
        <Summary label="Equipo y ambiente" value={[equipment?.nickname, homeRoom].filter(Boolean).join(' · ')} action="Editar equipo y ubicación" onClick={() => onEdit('location')} />
        <Summary label="Capacidad y tecnología" value={characteristics} action="Editar características del equipo" onClick={() => onEdit('details')} />
        <Summary label="Problema o servicio" value={issueLabel} action="Editar problema" onClick={() => onEdit('issue')} />
        <Summary label="Detalles" value={[timing, contextLabel, frequency, maintenance, installation, details.description].filter(Boolean).join(' · ')} action="Editar detalles" onClick={() => onEdit('details')} />
        <Summary label="Fotos privadas" value={`${verifiedPhotos} guardadas${pendingPhotos ? ` · ${pendingPhotos} pendientes de guardar` : ''}`} action="Editar fotos" onClick={() => onEdit('details')} />
        <Summary label="Dirección" value={address} action="Editar dirección" onClick={() => onEdit('location')} />
        <Summary label="Preferencia de visita" value={[answers.schedule?.preferredDate, answers.schedule?.preferredTimeWindow].filter(Boolean).join(' · ')} action="Editar horario" onClick={() => onEdit('schedule')} />
      </dl>
    </details>
  </>
}
function Summary({ label, value, action, onClick }: { label: string; value: string; action: string; onClick: () => void }) { return <div className={styles.summaryRow}><div><dt>{label}</dt><dd>{value || 'Por completar'}</dd></div><button className={styles.textButton} aria-label={action} onClick={onClick}>Editar</button></div> }
