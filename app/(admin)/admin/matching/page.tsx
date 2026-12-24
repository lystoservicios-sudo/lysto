import { Header } from '@/components/admin/admin-ui'
import { ServiceOffers } from '@/components/pricing/service-offers'

export default function Page() {
  return (
    <>
      <Header
        title="Asignaciones"
        description="Elegí el horario de la visita y verificá qué técnicos están disponibles."
      />
      <ServiceOffers />
    </>
  )
}
