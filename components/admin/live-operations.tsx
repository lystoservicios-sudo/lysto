import type { OperatorQueueItem } from '@/lib/operations/queue-service'
import { teamSupportStatusLabels } from '@/lib/support/customer-content'
import { adminLabel } from './admin-model'
import { ActionLink, Header } from './admin-ui'
import { OperationsQueue, type QueueRow } from './operations-queue'
import { RecordDirectory } from './record-directory'

const localDateTime = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires'
})

function toQueueRow(item: OperatorQueueItem, now: number): QueueRow {
  return {
    kind: item.entityType,
    state: item.entityType === 'support_case' ? teamSupportStatusLabels[item.status] ?? 'En seguimiento' : adminLabel(item.status),
    priority: item.priority,
    action: item.nextAction,
    href: item.entityType === 'request' ? `/admin/solicitudes/${item.id}`
      : item.entityType === 'job' ? `/admin/trabajos/${item.id}` : `/admin/reclamos?caseId=${item.id}`,
    overdue: Boolean(item.dueAt && Date.parse(item.dueAt) < now),
    due: item.dueAt ? localDateTime.format(new Date(item.dueAt)) : null,
    // Requests have no assignee in this read model. Support may return the opener instead.
    unassigned: item.entityType === 'job' ? !item.assignedTo
      : item.entityType === 'support_case' && (!item.assignedTo || item.nextAction === 'Asignar responsable')
  }
}

export function OperationsDashboard({ queue, nextHref, report = false, canCreate = false, paged = false }: {
  queue: { items: OperatorQueueItem[]; total: number }
  nextHref?: string
  report?: boolean
  canCreate?: boolean
  paged?: boolean
}) {
  const now = Date.now()
  const due = (item: OperatorQueueItem) => item.dueAt ? Date.parse(item.dueAt) : Infinity
  const rank = (item: OperatorQueueItem) => item.priority === 'critical' ? 0 : due(item) < now ? 1 : item.priority === 'high' ? 2 : 3
  const tasks = [...queue.items].sort((a, b) => rank(a) - rank(b) || due(a) - due(b)).map(item => toQueueRow(item, now))
  return <>
    <Header title={report ? 'Reporte de operaciones' : 'Operaciones'}
      description={report ? 'Cómo se distribuyen los pendientes y dónde se demoró la atención.' : 'Revisá qué requiere atención y abrí el caso para avanzar.'}
      back={paged ? { href: report ? '/admin/reportes' : '/admin/dashboard', label: 'Volver a la primera página' } : undefined}
      action={report ? <ActionLink href="/admin/dashboard">Ver operaciones</ActionLink> : canCreate ? <ActionLink href="/admin/solicitudes/nueva" primary>Crear solicitud</ActionLink> : undefined} />
    <OperationsQueue key={nextHref ?? 'end'} tasks={tasks} total={queue.total} nextHref={nextHref} report={report} />
  </>
}

type RecordRow = {
  id: string; status?: string; createdAt?: string; nickname?: string
  preferredDate?: string | null; preferredWindow?: string | null; scheduledDate?: string | null; timeWindow?: string | null
  type?: string | null; brand?: string | null; model?: string | null
}
export function LiveRecords({ title, description, rows, href, nextHref, total, firstHref, embedded }: {
  title: string; description: string; rows: readonly RecordRow[]
  href?: (id: string) => string; nextHref?: string; firstHref?: string; total?: number; embedded?: boolean
}) {
  const records = rows.map(row => {
    const day = row.scheduledDate ?? row.preferredDate
    const slot = row.timeWindow ?? row.preferredWindow
    const visit = [day?.split('-').reverse().join('/'), slot].filter(Boolean).join(' · ')
    const type = 'preferredDate' in row ? 'Solicitud' : 'scheduledDate' in row ? 'Trabajo' : 'Equipo'
    const name = row.nickname || (visit ? (type === 'Solicitud' ? 'Preferencia · ' : 'Visita · ') + visit : type + ' sin fecha')
    const model = [row.brand, row.model, row.type?.replaceAll('_', ' ')].filter(Boolean).join(' · ')
    const created = row.createdAt ? localDateTime.format(new Date(row.createdAt)) : ''
    const reference = row.nickname ? '' : type + ' #' + row.id.slice(0, 8).toUpperCase()
    return {
      id: row.id, name, href: href?.(row.id), status: row.status,
      detail: [model, reference, created && 'Alta ' + created].filter(Boolean).join(' · ')
    }
  })
  return <>
    {!embedded && <Header title={title} description={description}
      back={firstHref ? { href: firstHref, label: 'Volver a la primera página' } : undefined} />}
    <RecordDirectory key={nextHref ?? 'end'} title={embedded ? title : 'Listado de ' + title.toLowerCase()} rows={records}
      nextHref={nextHref} total={total ?? rows.length} firstHref={embedded ? firstHref : undefined} />
  </>
}

export function CatalogConsole({ title, rows }: {
  title: string
  rows: readonly { id: string; name?: string; label?: string; slug?: string; active?: boolean; required?: boolean; description?: string | null; city?: string; province?: string }[]
}) {
  const items = rows.map(row => ({
    id: row.id, name: row.name || row.label || row.slug || 'Sin nombre',
    detail: [row.city, row.province].filter(Boolean).join(', ') || row.description ||
      (row.required === undefined ? '' : row.required ? 'Pregunta obligatoria' : 'Pregunta opcional'),
    status: row.active === false ? 'Inactivo' : 'Activo'
  }))
  return <>
    <Header title={title} description={title === 'Zonas' ? 'Consultá la cobertura disponible por ciudad y provincia.'
      : title === 'Servicios' ? 'Revisá qué categorías están disponibles para los clientes.'
        : 'Consultá las preguntas que se hacen al pedir un servicio.'} />
    <RecordDirectory title="Configuración vigente" rows={items} total={items.length} catalog />
  </>
}
