import { PaymentPanel } from '@/components/payments/payment-panel'
import { ProPage } from '@/components/pro/pro-ui'
export default function Page() {
  return (
    <ProPage title="Mis cobros" description="Revisá el estado y los importes de cada servicio.">
      <PaymentPanel role="professional" />
    </ProPage>
  )
}
