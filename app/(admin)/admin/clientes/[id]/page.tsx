import { notFound } from 'next/navigation'
import { ActionLink, Badge, Header, Panel } from '@/components/admin/admin-ui'
import { Mail, Phone } from 'lucide-react'
import { requirePageSession } from '@/lib/auth/session'
import { adminCustomerDetail, adminCustomerLabel } from '@/lib/operations/admin-console'
import { z } from 'zod'

const localDateTime = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires'
})

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()
  const session = await requirePageSession('admin')
  const record = await adminCustomerDetail(session, id)
  const canCreate = session.permissions.includes('owner') || (session.permissions.includes('operations') && session.permissions.includes('finance'))
  if (!record) notFound()
  return (
    <>
      <Header
        title={adminCustomerLabel(record.profile)}
        back={{ href: '/admin/clientes', label: 'Volver a Clientes' }}
        description="Contacto, solicitudes y equipos del cliente."
        action={canCreate ? <ActionLink href={`/admin/solicitudes/nueva?customerId=${id}`} primary>Crear solicitud</ActionLink> : undefined}
      />
      <div className="adm-equal-col">
        <Panel title="Contacto">
          <div className="adm-stack">
            {record.profile.phone
              ? <a className="adm-button" href={`tel:${record.profile.phone.replace(/[^\d+]/g, '')}`}><Phone size={18} />{record.profile.phone}</a>
              : <p>Sin teléfono registrado.</p>}
            {record.profile.email
              ? <a className="adm-button" href={`mailto:${record.profile.email}`}><Mail size={18} />{record.profile.email}</a>
              : <p>Sin correo registrado.</p>}
            <ActionLink href={`/admin/calculadora?customerId=${id}`}>Preparar presupuesto</ActionLink>
          </div>
        </Panel>
        <Panel title="Equipos recientes">
          {!record.equipment.length && <p>Este cliente todavía no registró equipos.</p>}
          {record.equipment.map(item => (
            <div className="adm-list-item" key={item.id}>
              <div>
                <strong>{item.nickname || 'Equipo sin nombre'}</strong>
                <small>{[item.brand, item.model].filter(Boolean).join(' · ') || 'Marca y modelo sin registrar'}</small>
              </div>
              <Badge value={item.archived_at ? 'Archivado' : 'Activo'} />
            </div>
          ))}
        </Panel>
      </div>
      <Panel title="Solicitudes recientes">
        {!record.requests.length && <p>Este cliente todavía no tiene solicitudes.</p>}
        {record.requests.map(request => (
          <div className="adm-list-item" key={request.id}>
            <div>
              <strong>{localDateTime.format(new Date(request.created_at))}</strong>
              <small>Solicitud #{request.id.slice(0, 8).toUpperCase()}</small>
              <Badge value={request.status} />
            </div>
            <ActionLink href={`/admin/solicitudes/${request.id}`}>Ver solicitud</ActionLink>
          </div>
        ))}
      </Panel>
    </>
  )
}
