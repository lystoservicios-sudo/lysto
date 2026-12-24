import { ServiceOffers } from '@/components/pricing/service-offers'
import { ProPage } from '@/components/pro/pro-ui'

export default function Page() {
  return <ProPage title="Presupuestos" description="Revisá los servicios que te propuso Lysto." back={{ href: '/pro/mas', label: 'Más' }}>
    <ServiceOffers />
  </ProPage>
}
