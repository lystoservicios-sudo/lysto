'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronRight, Search } from 'lucide-react'
import { adminLabel, matchesSearch } from './admin-model'
import { Badge, Button, Panel } from './admin-ui'

type RecordItem = { id: string; name: string; detail: string; status?: string; href?: string }
type Props = { rows: RecordItem[]; total: number; title: string; nextHref?: string; firstHref?: string; catalog?: boolean }

export function RecordDirectory({ rows, total, title, nextHref, firstHref, catalog }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const count = useId()
  const statuses = Array.from(new Set(rows.flatMap(row => row.status ? [row.status] : [])))
  const visible = rows.filter(row => (!status || row.status === status) &&
    matchesSearch(query, [row.name, row.id, row.detail, row.status ? adminLabel(row.status) : '']))
  return (
    <Panel title={title} action={firstHref && <Link className="adm-back" href={firstHref}>Volver al inicio del listado</Link>}>
      {rows.length > 1 && <div className="adm-record-filters">
        <label className="adm-search">
          <Search size={18} aria-hidden />
          <input type="search" placeholder="Buscar en esta página" aria-describedby={count}
            aria-label={'Buscar en ' + title.toLowerCase()} value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {statuses.length > 1 && <select aria-label={'Estado en ' + title.toLowerCase()} value={status}
          onChange={event => setStatus(event.target.value)}>
          <option value="">Todos los estados</option>
          {statuses.map(value => <option key={value} value={value}>{adminLabel(value)}</option>)}
        </select>}
      </div>}
      {!!rows.length && <p className="adm-row-count" aria-live="polite" id={count}>
        {visible.length} de {rows.length} en esta página{total > rows.length && ' · ' + total + ' en total'}
      </p>}
      {visible.map(row => <article className="adm-list-item" key={row.id}>
        <div>
          <strong>{row.name}</strong>
          {row.status && <p><Badge value={row.status} /></p>}
          {row.detail && <small>{row.detail}</small>}
        </div>
        {row.href && <Link className="adm-button adm-button-secondary" href={row.href}>Abrir <ArrowUpRight size={16} aria-hidden /></Link>}
      </article>)}
      {!rows.length ? <p>{catalog ? 'No hay elementos configurados.' : 'No hay registros en esta página.'}</p>
        : !visible.length && <div className="adm-empty">
          <p>No encontramos coincidencias en esta página.</p>
          <Button onClick={() => { setStatus(''); setQuery('') }}>Limpiar filtros</Button>
        </div>}
      {nextHref && <Link className="adm-page-next" href={nextHref}>Ver siguientes registros<ChevronRight size={16} aria-hidden /></Link>}
    </Panel>
  )
}
