import { ServiceOffers } from '@/components/pricing/service-offers'
import { ProPage } from '@/components/pro/pro-ui'

export default function Page() {
  return (
    <ProPage
      title="Mis solicitudes"
      description="Revisá el horario y el importe antes de responder."
      back={{ href: '/pro/dashboard', label: 'Mi jornada' }}
    >
      <ServiceOffers />
    </ProPage>
  )
}
