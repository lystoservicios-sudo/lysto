import Link from 'next/link'
import { Header } from '@/components/admin/admin-ui'
import { PaymentPanel } from '@/components/payments/payment-panel'

export default function Page() {
  return <>
    <Header title="Movimientos de cobro" description="Revisá el estado de cada operación y los importes de Lysto y del profesional."
      action={<Link className="adm-button adm-button-secondary" href="/admin/pagos">Gestión de pagos</Link>} />
    <PaymentPanel role="admin" />
  </>
}
