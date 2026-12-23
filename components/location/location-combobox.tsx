'use client'

import { useCombobox } from 'downshift'
import { useEffect, useState } from 'react'

import { locationSuggestionSchema, type LocationKind, type LocationSuggestion } from '@/lib/location/contracts'
import { findArgentineProvince } from '@/lib/location/provinces'
import styles from './location-fields.module.css'

type Context = Partial<Pick<LocationSuggestion, 'provinceId' | 'province' | 'cityId' | 'city' | 'streetId' | 'street'>>

export function locationAccessMessage(status: number) {
  if (status === 401) return 'Tu sesión terminó. Volvé a ingresar para verificar la dirección.'
  if (status === 403) return 'Tu cuenta no tiene permiso para verificar direcciones.'
  if (status === 429) return 'Hay demasiadas consultas. Esperá un momento y volvé a intentar.'
  return ''
}

export function LocationCombobox({ id, label, name, value, kind, context, onChange, onSelect, disabled = false,
  required = false, className = '', inputClassName = '', minChars = kind === 'address' ? 1 : 2, placeholder,
  ariaInvalid, ariaDescribedBy, searchEnabled = true }:
  { id: string; label: string; name?: string; value: string; kind: LocationKind; context?: Context;
    onChange: (value: string) => void; onSelect: (item: LocationSuggestion) => void; disabled?: boolean;
    required?: boolean; className?: string; inputClassName?: string; minChars?: number; placeholder?: string;
    ariaInvalid?: boolean; ariaDescribedBy?: string; searchEnabled?: boolean }) {
  const [items, setItems] = useState<LocationSuggestion[]>([])
  const [busy, setBusy] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [failure, setFailure] = useState('')
  const [retry, setRetry] = useState(0)
  const query = value.trim()
  const contextKey = JSON.stringify(context ?? {})
  const combo = useCombobox({
    id, items, inputValue: value, itemToString: (item) => item?.label ?? '',
    // Downshift normally selects the highlighted option on blur. A visit or
    // technician base must be explicitly chosen by click, touch or Enter.
    stateReducer: (state, { type, changes }) => type === useCombobox.stateChangeTypes.InputBlur
      ? { ...state, isOpen: false, highlightedIndex: -1 }
      : changes,
    onInputValueChange: ({ inputValue, type }) => {
      if (type === useCombobox.stateChangeTypes.InputChange && inputValue !== undefined && inputValue !== value) onChange(inputValue)
    },
    onSelectedItemChange: ({ selectedItem }) => { if (selectedItem) onSelect(selectedItem) }
  })
  const canSearch = !disabled && searchEnabled && query.length >= minChars
  useEffect(() => {
    setItems([]); setBusy(false); setAttempted(false)
    if (!canSearch) { setFailure(''); return }
    // Do not look up saved or just-confirmed addresses on render. Keep a
    // failed search's retry button available when the user tabs to it.
    if (!combo.isOpen) return
    const controller = new AbortController()
    setFailure('')
    const timer = window.setTimeout(async () => {
      setBusy(true)
      try {
        const params = new URLSearchParams({ kind, query })
        Object.entries(context ?? {}).forEach(([key, entry]) => { if (entry) params.set(key, String(entry)) })
        const response = await fetch(`/api/location/suggestions?${params}`, { credentials: 'same-origin', signal: controller.signal })
        if (controller.signal.aborted) return
        if (!response.ok) {
          setFailure(locationAccessMessage(response.status) || 'No pudimos cargar opciones. Intentá nuevamente.')
          return
        }
        const payload = await response.json() as { suggestions?: unknown }
        if (controller.signal.aborted) return
        const selectedProvince = findArgentineProvince(context?.provinceId) ?? findArgentineProvince(context?.province)
        const suggestions = locationSuggestionSchema.array().parse(payload.suggestions).filter(item => kind !== 'address' || !selectedProvince ||
          (findArgentineProvince(item.provinceId) ?? findArgentineProvince(item.province))?.id === selectedProvince.id)
        setItems(suggestions); setAttempted(true)
      } catch {
        if (!controller.signal.aborted) setFailure('No pudimos cargar opciones. Intentá nuevamente.')
      } finally { if (!controller.signal.aborted) setBusy(false) }
    }, 300)
    return () => { window.clearTimeout(timer); controller.abort() }
    // contextKey is the stable dependency; using the object would restart on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSearch, combo.isOpen, query, kind, contextKey, retry])
  const open = canSearch && combo.isOpen && items.length > 0
  const menuProps = { ...combo.getMenuProps({ 'aria-label': `${label} opciones` }), 'aria-labelledby': undefined }
  return <div className={`${styles.field} ${className}`.trim()}>
    <label {...combo.getLabelProps()} htmlFor={id}>{label}</label>
    <input {...combo.getInputProps({ id, name, required, disabled, maxLength: 200, className: inputClassName, autoComplete: 'off', placeholder,
      'aria-expanded': open, 'aria-busy': busy || undefined, 'aria-invalid': ariaInvalid || undefined, 'aria-describedby': ariaDescribedBy })} />
    {busy && <span className={styles.busy} aria-hidden="true" />}
    <ul {...menuProps} className={styles.menu} hidden={!open}>
      {open && items.map((item, index) => <li key={item.id} {...combo.getItemProps({ item, index })} className={styles.option} data-highlighted={combo.highlightedIndex === index}>
        <strong>{item.label}</strong>{item.secondary && <span>{item.secondary}</span>}
      </li>)}
    </ul>
    {canSearch && failure && <>
      <p className={styles.status} role="status">{failure}</p>
      <button type="button" className={styles.retry} onClick={() => {
        document.getElementById(id)?.focus()
        combo.openMenu()
        setRetry(current => current + 1)
      }}>Reintentar búsqueda</button>
    </>}
    {canSearch && attempted && !items.length && <p className={styles.status} role="status">No encontramos coincidencias.</p>}
  </div>
}

