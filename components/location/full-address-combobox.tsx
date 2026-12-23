'use client'

import { useEffect, useRef, useState } from 'react'
import { resolvedAddressSchema, type LocationSuggestion, type ResolvedAddress } from '@/lib/location/contracts'
import { ARGENTINE_PROVINCES, findArgentineProvince } from '@/lib/location/provinces'
import { addressSearchQuery } from '@/lib/location/search-query'
import { LocationCombobox, locationAccessMessage } from './location-combobox'
import styles from './location-fields.module.css'

const provinceFromAddress = (value: string) => value.split(',').reverse().map(part => findArgentineProvince(part.trim())).find(Boolean)
type Verification = { pending: true } | { pending: false; message: string; retry?: LocationSuggestion } | null

export function FullAddressCombobox({ id, label, name, value, onChange, onResolved, onSelectionStart, onProvinceChange, onVerifyingChange,
  disabled = false, required = true, className = '', inputClassName = '', ariaInvalid, ariaDescribedBy, revisionKey, context }:
  { id: string; label: string; name?: string; value: string; onChange: (value: string) => void;
    onResolved: (value: { value: string; proof: string; address: ResolvedAddress }) => void; disabled?: boolean;
    required?: boolean; className?: string; inputClassName?: string; ariaInvalid?: boolean; ariaDescribedBy?: string;
    revisionKey?: string | number; onSelectionStart?: () => void; onProvinceChange?: (province: string) => void;
    onVerifyingChange?: (pending: boolean) => void;
    context?: Partial<Pick<LocationSuggestion, 'city' | 'cityId' | 'province' | 'provinceId'>> }) {
  const contextProvince = findArgentineProvince(context?.provinceId) ?? findArgentineProvince(context?.province)
  const [provinceId, setProvinceId] = useState(() => contextProvince?.id ?? provinceFromAddress(value)?.id ?? '')
  const province = findArgentineProvince(provinceId)
  const revision = useRef(0)
  const recordRevision = useRef(revisionKey)
  const [verification, setVerificationState] = useState<Verification>(null)
  const resolutionError = verification && !verification.pending ? verification : null
  const active = useRef<AbortController | null>(null)
  // Publish the pending flag and the resolved value in the same render.
  function setVerification(next: Verification) {
    setVerificationState(next)
    onVerifyingChange?.(Boolean(next?.pending))
  }
  useEffect(() => () => {
    active.current?.abort()
    onVerifyingChange?.(false)
  }, [onVerifyingChange])
  useEffect(() => {
    revision.current += 1
    active.current?.abort()
    setVerification(null)
    if (contextProvince) setProvinceId(contextProvince.id)
    else if (recordRevision.current !== revisionKey) setProvinceId(provinceFromAddress(value)?.id ?? '')
    recordRevision.current = revisionKey
    // value is read only when the parent changes the record revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revisionKey, contextProvince?.id])
  const change = (next: string) => {
    if (disabled || !province) return
    revision.current += 1
    active.current?.abort()
    setVerification(null)
    onChange(next)
  }
  const changeProvince = (next: string) => {
    if (disabled) return
    const nextProvince = findArgentineProvince(next)
    revision.current += 1
    active.current?.abort()
    setVerification(null)
    setProvinceId(nextProvince?.id ?? '')
    onSelectionStart?.()
    if (onProvinceChange) onProvinceChange(nextProvince?.name ?? '')
    else onChange('')
  }
  const resolve = async (item: LocationSuggestion) => {
    const itemProvince = findArgentineProvince(item.provinceId) ?? findArgentineProvince(item.province)
    if (!province || itemProvince?.id !== province.id || !item.street || !item.number || !item.city || !item.province) return
    onSelectionStart?.()
    const ticket = ++revision.current
    setVerification({ pending: true })
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    try {
      const response = await fetch('/api/location/resolve', { method: 'POST', credentials: 'same-origin', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ street: item.street, number: item.number, city: item.city,
          province: province.name, provinceId: province.id, cityId: item.cityId, streetId: item.streetId }) })
      if (controller.signal.aborted || ticket !== revision.current) return
      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 429
        setVerification({ pending: false, retry: retryable ? item : undefined,
          message: locationAccessMessage(response.status) || (retryable
            ? 'No pudimos confirmar la dirección en este momento. Volvé a intentar.'
            : 'No pudimos confirmar la dirección. Revisá calle, altura y localidad, o elegí otra opción.') })
        return
      }
      const payload = await response.json() as { address: unknown; proof: unknown }
      const address = resolvedAddressSchema.parse(payload.address)
      if (address.provinceId !== province.id || findArgentineProvince(address.province)?.id !== province.id ||
          address.number !== item.number || (item.streetId && address.streetId !== item.streetId) ||
          (item.cityId && address.cityId !== item.cityId) ||
          !Number.isFinite(address.latitude) || !Number.isFinite(address.longitude) || typeof payload.proof !== 'string' || !payload.proof)
        throw new Error('address_resolution_mismatch')
      if (controller.signal.aborted || ticket !== revision.current) return
      setVerification(null)
      onResolved({ value: address.formattedAddress, address, proof: payload.proof })
    } catch {
      if (!controller.signal.aborted && ticket === revision.current)
        setVerification({ pending: false, retry: item, message: 'No pudimos confirmar la dirección. Reintentá o elegí otra opción.' })
    }
  }
  const searchContext = { ...context, provinceId: province?.id, province: province?.name }
  const query = addressSearchQuery({ kind: 'address', query: value, ...searchContext })
  return <>
    <div className={[styles.field, styles.province, className].filter(Boolean).join(' ')}>
      <label htmlFor={id + '-province'}>Provincia</label>
      <select id={id + '-province'} value={provinceId} required={required} disabled={disabled} className={inputClassName}
        onChange={event => changeProvince(event.target.value)}>
        <option value="">Elegí una provincia</option>
        {ARGENTINE_PROVINCES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </div>
    <LocationCombobox id={id} name={name} label={label} value={value} kind="address"
      searchEnabled={Boolean(query.street && query.number) && !verification?.pending}
      disabled={disabled || !province} context={searchContext} required={required} placeholder="Escribí calle y número"
      className={className} inputClassName={inputClassName} ariaInvalid={Boolean(resolutionError) || ariaInvalid}
      ariaDescribedBy={[ariaDescribedBy, id + '-search-hint', resolutionError ? id + '-resolution-error' : undefined].filter(Boolean).join(' ')}
      onChange={change} onSelect={item => void resolve(item)} />
    <p id={id + '-search-hint'} className={styles.status} aria-live="polite">{verification?.pending
      ? 'Verificando dirección…'
      : province ? 'Escribí la calle y la altura y elegí una opción. Si hay varias, agregá la localidad después de una coma.'
        : 'Primero elegí la provincia del domicilio.'}</p>
    {resolutionError && <div>
      <p id={id + '-resolution-error'} role="alert" className={styles.error}>{resolutionError.message}</p>
      {resolutionError.retry && <button type="button" className={styles.retry} disabled={disabled}
        onClick={() => void resolve(resolutionError.retry!)}>Reintentar verificación</button>}
    </div>}
  </>
}
