import { LiveRecords } from '@/components/admin/live-operations'
import { Header } from '@/components/admin/admin-ui'
import { SavedQuotes } from '@/components/pricing/saved-quotes'
import { requirePageSession } from '@/lib/auth/session'
import { adminResource } from '@/lib/operations/admin-console'
import { ManagedServiceRequestList } from '@/components/admin/managed-service-request-list'
import { readAdminRequests } from '@/lib/admin/service-request-service'

export default async function Page({
  searchParams
}: {
  searchParams: Promise<{ cursor?: string; managedCursor?: string }>
}) {
  const { cursor, managedCursor } = await searchParams
  const session = await requirePageSession('admin')
  const canCreate = session.permissions.includes('owner') || (session.permissions.includes('operations') && session.permissions.includes('finance'))
  const rows = await adminResource(session, 'requests', {
    pageSize: 25,
    cursor
  })
  const managed = canCreate ? await readAdminRequests(session, undefined, { cursor: managedCursor }) : null
  return (
    <div className="adm-stack">
      <Header title="Solicitudes" description="Revisá presupuestos y seguí los servicios que ya están en gestión." />
      <nav aria-label="Secciones de solicitudes" className="adm-jump-links">
        {managed && <a href="#preparadas">Preparadas por Lysto</a>}
        <a href="#presupuestos">Presupuestos</a>
        <a href="#en-gestion">En gestión</a>
      </nav>
      {managed ? <div id="preparadas"><ManagedServiceRequestList records={managed.items} total={managed.total} nextHref={managed.nextCursor
        ? `/admin/solicitudes?${new URLSearchParams({ ...(cursor ? { cursor } : {}), managedCursor: managed.nextCursor })}#preparadas`
        : undefined} /></div> : null}
      <div id="presupuestos">
      <SavedQuotes
        internal
        canReview
        heading="Solicitudes de presupuesto de clientes"
        description="Verificá el alcance y los importes. Cuando el cliente acepte el presupuesto, podrás asignar un técnico."
      />
      </div>
      <div id="en-gestion">
      <LiveRecords
        embedded
        firstHref={cursor ? '/admin/solicitudes#en-gestion' : undefined}
        title="Solicitudes en gestión"
        description="Solicitudes registradas y servicios que requieren seguimiento operativo."
        rows={rows.items}
        href={(id) => `/admin/solicitudes/${id}`}
        total={rows.total}
        nextHref={
          rows.nextCursor
            ? `/admin/solicitudes?${new URLSearchParams({ cursor: rows.nextCursor, ...(managedCursor ? { managedCursor } : {}) })}#en-gestion`
            : undefined
        }
      />
      </div>
    </div>
  )
}
