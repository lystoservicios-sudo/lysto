'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AlarmClock, ArrowUpRight, CalendarClock, CheckCircle2, ChevronRight, ClipboardList, Headset, ListFilter, UserRoundSearch, Wrench } from 'lucide-react'
import { supportPriorityLabels } from '@/lib/support/customer-content'
import { Panel } from './admin-ui'

const entities = {
  request: { title: 'Solicitud', group: 'Solicitudes', icon: ClipboardList },
  job: { title: 'Trabajo', group: 'Trabajos', icon: Wrench },
  support_case: { title: 'Consulta', group: 'Consultas', icon: Headset }
} as const

export type QueueRow = {
  href: string
  kind: keyof typeof entities
  state: string
  action: string
  priority: string
  overdue: boolean
  due: string | null
  unassigned: boolean
}

type Filter = 'all' | 'overdue' | 'priority' | 'unassigned' | keyof typeof entities

export function OperationsQueue({ tasks, total, nextHref, report }: {
  tasks: QueueRow[]; total: number; nextHref?: string; report: boolean
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const high = (row: QueueRow) => ['high', 'critical'].includes(row.priority)
  const filters = [
    { key: 'all', label: 'Pendientes', detail: 'Todas las páginas', value: total, icon: ListFilter },
    { key: 'overdue', label: 'Plazo vencido', detail: 'Revisar primero', value: tasks.filter(row => row.overdue).length, icon: AlarmClock },
    { key: 'priority', label: 'Prioridad alta', detail: 'Alta o crítica', value: tasks.filter(high).length, icon: CalendarClock },
    { key: 'unassigned', label: 'Sin asignar', detail: 'Trabajos y consultas', value: tasks.filter(row => row.unassigned).length, icon: UserRoundSearch }
  ] as const
  const matches = tasks.filter(task => {
    if (filter === 'all') return true
    if (filter === 'overdue') return task.overdue
    if (filter === 'priority') return high(task)
    if (filter === 'unassigned') return task.unassigned
    return task.kind === filter
  })
  const scope = total > tasks.length ? 'Los filtros se aplican a esta página.' : 'Elegí un indicador para filtrar.'
  const toggle = (key: Filter) => setFilter(current => current === key ? 'all' : key)
  return <>
    <div>
      <div className="adm-queue-metrics" role="group" aria-label="Filtrar operaciones">
        {filters.map(({ key, label, detail, value, icon: Icon }) => (
          <button key={key} type="button" data-filter={key} data-empty={!value} aria-pressed={filter === key}
            onClick={() => toggle(key)}>
            <span>{label}</span>
            <strong>{value}</strong>
            <Icon size={20} aria-hidden />
            <small>{detail}</small>
          </button>
        ))}
      </div>
      <p className="adm-filter-note">{scope}</p>
    </div>
    {report && <Panel title="Pendientes por área" description="Seleccioná un área para revisar sus casos en esta página.">
      <div className="adm-report-groups">
        {(Object.keys(entities) as QueueRow['kind'][]).map(key => {
          const subset = tasks.filter(task => task.kind === key)
          return <button key={key} type="button" aria-pressed={filter === key} onClick={() => toggle(key)}>
            <span>{entities[key].group}</span>
            <strong>{subset.length}</strong>
            <meter min={0} max={Math.max(tasks.length, 1)} value={subset.length} aria-label={entities[key].group} />
            <small>Fuera de plazo · {subset.filter(task => task.overdue).length}</small>
          </button>
        })}
      </div>
    </Panel>}
    <Panel title={filter === 'all' ? 'Próximas acciones' : filters.find(item => item.key === filter)?.label ?? 'Casos del área'}
      description="Primero los casos críticos y los plazos de gestión vencidos."
      action={filter !== 'all' && <button type="button" className="adm-button adm-button-secondary" onClick={() => setFilter('all')}>Ver todos</button>}>
      <p className="adm-row-count" aria-live="polite">{matches.length} de {tasks.length} en esta página</p>
      {matches.map(row => {
        const { title, icon: Icon } = entities[row.kind]
        return <article className="adm-operation" key={row.href} data-urgent={row.overdue || high(row)}>
          <span className="adm-operation-icon" aria-hidden><Icon size={20} /></span>
          <div>
            <p>{title} · {row.state}</p>
            <strong>{row.action}</strong>
            <div className="adm-operation-meta">
              {row.due && <span className={row.overdue ? 'is-late' : ''}>{row.overdue ? 'Venció' : 'vence'} {row.due}</span>}
              {high(row) && <span className={`adm-badge ${row.priority === 'critical' ? 'red' : 'amber'}`}>Prioridad {supportPriorityLabels[row.priority]}</span>}
              {row.unassigned && <span>{row.kind === 'job' ? 'Sin técnico' : 'Sin responsable'}</span>}
            </div>
          </div>
          <Link className="adm-button adm-button-secondary" href={row.href} aria-label="Abrir">
            Abrir <ArrowUpRight size={16} aria-hidden />
          </Link>
        </article>
      })}
      {!matches.length && <div className="adm-empty">
        <CheckCircle2 size={24} aria-hidden />
        <p>{filter !== 'all' ? 'No hay casos con ese filtro en esta página.' : total ? 'No hay casos en esta página.' : 'No hay operaciones pendientes.'}</p>
      </div>}
      {nextHref && <Link className="adm-page-next" href={nextHref}>Ver siguientes registros<ChevronRight size={16} aria-hidden /></Link>}
    </Panel>
  </>
}
