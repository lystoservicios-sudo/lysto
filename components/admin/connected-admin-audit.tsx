'use client'

import { useState } from 'react'
import type { AdminAuditRecord, AdminPage } from '@/lib/admin/permissions-service'
import { privateRequest, requestError } from '@/lib/http/private-client'
import { Button, Header, Panel } from './admin-ui'
import { adminLabel, matchesSearch } from './admin-model'

const metadataLabels: Record<string, string> = {
  before: 'Permisos anteriores',
  after: 'Permisos nuevos',
  reason: 'Motivo',
  status: 'Estado',
  from_status: 'Estado anterior',
  to_status: 'Nuevo estado',
  permissions: 'Permisos',
  decision: 'Decisión',
  definitive: 'Definitivo',
  amount: 'Importe',
  retry_seconds: 'Segundos hasta el reintento',
  attempt_count: 'Intentos',
  job_id: 'Trabajo',
  payment_id: 'Pago',
  professional_id: 'Profesional',
  request_id: 'Solicitud'
}

const actions: Record<string, string> = {
  'admin.permissions.updated': 'Cambio de permisos',
  'admin.permissions.provisioned': 'Alta de permisos',
  'customer_request.contract_prepared': 'Contrato de servicio preparado',
  'customer_request.payment_confirmed': 'Pago de solicitud confirmado',
  'customer_request.policy.base_prices_updated': 'Cambio de precios base',
  'customer_request.visit_ready': 'Visita preparada',
  'professional.document.reviewed': 'Revisión de documento',
  'professional.application.submitted': 'Postulación recibida',
  'professional.policy.activated': 'Requisitos profesionales actualizados',
  'professional.policy.drafted': 'Borrador de requisitos guardado',
  'professional.invitation.accepted': 'Invitación aceptada',
  'professional.invitation.cancelled': 'Invitación cancelada',
  'professional.invitation.renewed': 'Invitación renovada',
  'professional.invited': 'Invitación a profesional',
  'professional.approved': 'Profesional aprobado',
  'professional.rejected': 'Postulación rechazada',
  'professional.suspended': 'Profesional suspendido',
  'professional.revalidation_requested': 'Actualización documental solicitada',
  'pricing.policy.updated': 'Actualización de tarifas',
  'pricing.quote.accepted': 'Presupuesto aceptado',
  'pricing.quote.reviewed': 'Revisión de presupuesto',
  'pricing.quote.calculated': 'Presupuesto calculado',
  'job.assigned': 'Trabajo asignado',
  'job.cancelled': 'Trabajo cancelado',
  'job.completed': 'Trabajo finalizado',
  'payment.approved': 'Pago aprobado',
  'payment.failed': 'Pago fallido',
  'payment.refunded': 'Pago reintegrado',
  'request.admin_draft.saved': 'Borrador de solicitud guardado',
  'request.admin_created': 'Solicitud creada por administración',
  'request.created': 'Solicitud creada',
  'request.cancelled': 'Solicitud cancelada'
}

function metadataValue(key: string, value: unknown) {
  if (Array.isArray(value)) return value.map(adminLabel).join(', ') || 'Sin permisos'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'string' && key.endsWith('status')) return adminLabel(value)
  return String(value ?? '—')
}

export function ConnectedAdminAudit({ initial }: { initial: AdminPage<AdminAuditRecord> }) {
  const [page, setPage] = useState(initial)
  const [query, setQuery] = useState('')
  const visible = page.items.filter(item => matchesSearch(query, [
    actions[item.action] ?? '', item.action, item.entityType, item.entityId ?? '', item.actorProfileId ?? ''
  ]))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function load(more: boolean) {
    setPending(true)
    setError('')
    try {
      const result = await privateRequest<AdminPage<AdminAuditRecord>>(
        '/api/admin/audit' +
          (more && page.nextCursor ? '?cursor=' + encodeURIComponent(page.nextCursor) : '')
      )
      setPage((current) => ({
        ...result,
        items: more
          ? [
              ...current.items,
              ...result.items.filter(
                (item) => !current.items.some((existing) => existing.id === item.id)
              )
            ]
          : result.items
      }))
    } catch (error) {
      setError(requestError(error))
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <Header
        title="Auditoría"
        section="Control"
        description="Historial de acciones disponible según tus permisos actuales. Cada registro identifica la operación y su responsable."
        action={
          <Button disabled={pending} onClick={() => load(false)}>
            {pending ? 'Cargando…' : 'Recargar auditoría'}
          </Button>
        }
      />
      {error && (
        <p role="alert" className="adm-notice">
          {error}
        </p>
      )}
      <Panel
        title="Historial de acciones"
        description={`${visible.length} de ${page.total} registros accesibles`}
      >
        {!!page.items.length && <label className="adm-field mb-4">
          <span>Buscar en los registros cargados</span>
          <input type="search" placeholder="Acción, entidad o referencia" value={query} onChange={event => setQuery(event.target.value)} />
        </label>}
        {!!page.items.length && !visible.length && <p role="status">Ningún registro cargado coincide con la búsqueda.</p>}
        {!page.items.length && <p>No hay acciones registradas para tus permisos actuales.</p>}
        <div className="adm-audit-records">
          {visible.map((item) => (
            <article key={item.id} className="adm-audit-record">
              <h3>{actions[item.action] ?? item.action.replace(/[._]/g, ' ')}</h3>
              <dl className="adm-facts">
                <div>
                  <dt>Fecha</dt>
                  <dd>
                    <time dateTime={item.createdAt}>
                      {new Intl.DateTimeFormat('es-AR', {
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                        hourCycle: 'h23',
                        timeZone: 'America/Argentina/Buenos_Aires'
                      }).format(new Date(item.createdAt))}{' '}
                      (Argentina)
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>Responsable</dt>
                  <dd>{item.actorProfileId ? 'Perfil #' + item.actorProfileId.slice(0, 8) : 'Proceso del sistema'}</dd>
                </div>
                <div>
                  <dt>Referencia</dt>
                  <dd>{item.entityId ? '#' + item.entityId.slice(0, 8) : 'Sin referencia'}</dd>
                </div>
              </dl>
              <details className="adm-detail-toggle">
                <summary>Ver detalle del registro</summary>
                <dl className="adm-facts">
                  <div><dt>Acción registrada</dt><dd>{item.action}</dd></div>
                  {item.actorProfileId && <div><dt>Responsable</dt><dd>{item.actorProfileId}</dd></div>}
                  <div><dt>Entidad</dt><dd>{item.entityType}{item.entityId && ' · ' + item.entityId}</dd></div>
                  {Object.entries(item.metadata).map(([key, value]) => (
                    <div key={key}>
                      <dt>{metadataLabels[key] ?? key}</dt>
                      <dd>{metadataValue(key, value)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </article>
          ))}
        </div>
        {page.nextCursor && (
          <Button disabled={pending} onClick={() => load(true)}>
            Cargar más registros
          </Button>
        )}
      </Panel>
    </>
  )
}
