'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { z } from 'zod'
import { ActionLink, Button, Header, Panel } from '@/components/admin/admin-ui'
import {
  applyBasePriceChanges,
  basePriceCatalog,
  getBasePrice,
  getEffectiveBasePrice,
  parseBasePrice,
  type BasePriceCode
} from '@/lib/pricing/base-prices'
import { quotePolicySchema, type QuotePolicy } from '@/lib/pricing/service-quote'
import styles from './base-price-manager.module.css'

const recordSchema = z.object({
  id: z.string().uuid().nullable(),
  revision: z.number().int().nonnegative(),
  policy: quotePolicySchema
})
type PolicyRecord = z.infer<typeof recordSchema>
type PriceFields = Record<BasePriceCode, string>
const ars = (amount: number) => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(amount)
const dateLabel = (date: string) => date.split('-').reverse().join('/')
const fieldsFor = (policy: QuotePolicy) => Object.fromEntries(
  basePriceCatalog.map(({ code }) => [code, String(getBasePrice(policy, code))])
) as PriceFields
const priceGroups = [
  { group: 'issue', title: 'Motivos de solicitud', column: 'Motivo',
    description: 'Base para el presupuesto inicial. En instalación se aplica a todas las capacidades cuando se fija un precio por motivo.' },
  { group: 'service', title: 'Servicios técnicos', column: 'Servicio',
    description: 'Base de cada trabajo técnico. Si el motivo tiene un precio propio, ese precio se usa para su presupuesto inicial.' },
  { group: 'installation', title: 'Instalación por capacidad', column: 'Capacidad del equipo',
    description: 'Precios por tramo en frigorías por hora. Se aplican cuando la instalación no tiene un precio por motivo.' }
] as const

export function BasePriceManager() {
  const [record, setRecord] = useState<PolicyRecord | null>(null)
  const [fields, setFields] = useState<PriceFields | null>(null)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)

  const loadPolicy = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    setNotice('')
    setRecord(null)
    try {
      const result = await fetch('/api/pricing/policy', { cache: 'no-store', signal })
      const data = await result.json()
      if (!result.ok) throw new Error('load_failed')
      const current = recordSchema.parse(data)
      if (signal?.aborted) return
      setRecord(current)
      setFields(fieldsFor(current.policy))
      setReason('')
      setConflict(false)
    } catch {
      if (!signal?.aborted) setError('No se pudieron cargar las tarifas vigentes. Volvé a intentarlo.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadPolicy(controller.signal)
    return () => controller.abort()
  }, [loadPolicy])

  const changes: Partial<Record<BasePriceCode, number>> = {}
  let changedCount = 0
  let invalid = false
  if (record && fields) {
    for (const { code } of basePriceCatalog) {
      const value = parseBasePrice(fields[code])
      if (value === null) invalid = true
      if (value !== getBasePrice(record.policy, code)) {
        changedCount++
        if (value !== null) changes[code] = value
      }
    }
  }
  const expired = Boolean(record?.policy.approvedUntil &&
    Date.parse(`${record.policy.approvedUntil}T23:59:59.999-03:00`) < Date.now())
  const canSave = record && fields && changedCount > 0 && !invalid &&
    reason.trim().length >= 15 && reason.trim().length <= 2000 && !expired && !conflict && !loading && !saving

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || !record) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const policy = applyBasePriceChanges(record.policy, changes)
      const result = await fetch('/api/pricing/policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy: { ...policy, version: `lysto-base-${Date.now()}` },
          expectedRevision: record.revision,
          reason: reason.trim()
        })
      })
      const data = await result.json()
      if (!result.ok) {
        if (result.status === 409) {
          setConflict(true)
          setError('Otra persona actualizó las tarifas. Tus cambios siguen visibles. Cargá las tarifas vigentes antes de volver a editar; se descartarán estos cambios sin guardar.')
        } else {
          setError(typeof data.error === 'string' ? data.error : 'No se pudieron guardar los precios. Volvé a intentarlo.')
        }
        return
      }
      const saved = recordSchema.parse(data)
      setRecord(saved)
      setFields(fieldsFor(saved.policy))
      setReason('')
      setNotice('Precios base actualizados. Los presupuestos pendientes deben recalcularse; los aceptados conservan sus importes.')
    } catch {
      setError('No pudimos confirmar el guardado. Tus cambios siguen visibles. Podés reintentar o cargar las tarifas vigentes para verificar qué quedó guardado.')
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    if (!record) return
    setFields(fieldsFor(record.policy))
    setReason('')
    setNotice('')
    if (!conflict) setError('')
  }

  return (
    <div className={`adm-stack ${styles.manager}`}>
      <Header
        title="Precios base"
        section="Negocio"
        description="Actualizá la mano de obra de cada servicio. Los importes están expresados en pesos argentinos."
        action={<ActionLink href="/admin/calculadora">Abrir calculadora de servicios</ActionLink>}
      />

      {loading ? (
        <section className={`adm-panel ${styles.loading}`} aria-busy="true" aria-label="Cargando precios base">
          <p role="status">Cargando tarifas vigentes…</p>
          <div /><div /><div />
        </section>
      ) : null}

      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {!loading && !record ? <div><Button onClick={() => void loadPolicy()}>Reintentar carga</Button></div> : null}
      {notice ? <p role="status" className="adm-notice success">{notice}</p> : null}

      {!loading && record && fields ? (
        <>
          <div className={styles.context}>
            <p><strong>{expired ? 'Tarifas vencidas' : record.policy.approvedUntil
              ? `Tarifas aprobadas hasta el ${dateLabel(record.policy.approvedUntil)}` : 'Tarifas pendientes de aprobación'}</strong></p>
            <p>Fuente: {record.policy.source}</p>
            {expired ? (
              <p>La aprobación de estas tarifas venció. Para guardar nuevos precios, Finanzas debe revisar su vigencia en la calculadora. <a href="/admin/calculadora">Revisar vigencia de las tarifas</a>.</p>
            ) : !record.policy.approvedUntil ? (
              <p>Podés actualizar las bases, pero los presupuestos seguirán pendientes de validación comercial.</p>
            ) : null}
            <details className={styles.explanation}>
              <summary>Cómo se calcula el precio final</summary>
              <p>La mano de obra parte del precio base{record.policy.laborIndex !== 1
                ? ` multiplicado por el factor vigente de ${record.policy.laborIndex.toLocaleString('es-AR')}` : ''}. Se agregan los adicionales por dificultad, equipo y prioridad que correspondan, los materiales y el traslado de ida y vuelta. Al subtotal se aplica un {Math.round(record.policy.safetyRate * 100)}% de margen de seguridad.</p>
              <p>El precio base es una parte del presupuesto, no el total que paga el cliente.</p>
            </details>
          </div>

          <form onSubmit={save} noValidate className="adm-stack" aria-label="Editar precios base">
            <fieldset disabled={saving || conflict} className={styles.fieldset}>
              {priceGroups.map(({ group, title, column, description }) => (
                <Panel key={group}
                  title={title}
                  description={description}
                  className={styles.catalog}
                >
                  <table className={styles.table}>
                    <caption className={styles.srOnly}>{title}</caption>
                    <thead><tr><th scope="col">{column}</th><th scope="col">Base vigente</th><th scope="col">Precio base (ARS)</th></tr></thead>
                    <tbody>
                      {basePriceCatalog.filter(entry => entry.group === group).map(entry => {
                        const value = parseBasePrice(fields[entry.code])
                        const isInvalid = value === null
                        const changed = value !== getBasePrice(record.policy, entry.code)
                        const inputId = `base-${entry.code}`
                        return (
                          <tr key={entry.code}>
                            <th scope="row"><label htmlFor={inputId}>{entry.label}</label>{changed ? <span className={styles.changed}>Sin guardar</span> : null}</th>
                            <td data-label="Base vigente"><span className={styles.amount}>{ars(getBasePrice(record.policy, entry.code))}</span></td>
                            <td data-label="Precio base (ARS)">
                              <input id={inputId} aria-label={`Precio base de ${entry.label}`} aria-invalid={isInvalid}
                                aria-describedby={isInvalid ? `${inputId}-error` : record.policy.laborIndex !== 1 ? `${inputId}-effective` : undefined}
                                type="text" inputMode="decimal" autoComplete="off" maxLength={16}
                                value={fields[entry.code]}
                                onChange={event => {
                                  setFields({ ...fields, [entry.code]: event.target.value })
                                  setNotice('')
                                }}
                              />
                              {isInvalid ? <p id={`${inputId}-error`} className={styles.inputError}>Ingresá un importe mayor a 0, hasta $100.000.000 y con un máximo de 2 decimales.</p> : null}
                              {record.policy.laborIndex !== 1 && value !== null ? (
                                <p id={`${inputId}-effective`} className={styles.effective}>Mano de obra con factor: {ars(getEffectiveBasePrice({ ...record.policy, laborOverrides: { ...record.policy.laborOverrides, [entry.code]: value } }, entry.code))}</p>
                              ) : null}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </Panel>
              ))}

              <p className={styles.manual}>El recambio de compresor requiere cotización técnica según el equipo y el repuesto compatible.</p>

              <Panel title="Guardar actualización" description="Los cambios quedan registrados con tu usuario y el motivo indicado.">
                <div className={styles.reason}>
                  <label htmlFor="base-price-reason">Motivo del cambio</label>
                  <textarea id="base-price-reason" value={reason} minLength={15} maxLength={2000}
                    aria-describedby="base-price-reason-hint" placeholder="Por ejemplo: actualización de mano de obra según tarifario de noviembre."
                    onChange={event => setReason(event.target.value)} />
                  <p id="base-price-reason-hint">Describí la actualización en al menos 15 caracteres.</p>
                </div>
                <div className="adm-save-bar">
                  <div className={styles.saveSummary} aria-live="polite">
                    <p>{changedCount ? `${changedCount} ${changedCount === 1 ? 'precio base con cambios' : 'precios base con cambios'}` : 'No hay cambios pendientes.'}</p>
                    <p>Los presupuestos aceptados conservan sus importes.</p>
                  </div>
                  <div className="adm-inline">
                    <Button disabled={saving || (!changedCount && !reason)} onClick={discard}>Descartar cambios</Button>
                    <Button type="submit" variant="primary" disabled={!canSave}>{saving ? 'Guardando precios…' : 'Guardar precios base'}</Button>
                  </div>
                </div>
              </Panel>
            </fieldset>
          </form>
          {conflict || error ? <div><Button disabled={saving} onClick={() => void loadPolicy()}>Cargar tarifas vigentes</Button></div> : null}
        </>
      ) : null}
    </div>
  )
}
