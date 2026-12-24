import { requirePageSession } from '@/lib/auth/session'
import { AdminChargePanel } from './admin-charge-panel'
import { FinancialExceptionsPanel } from './financial-exceptions-panel'
import { PaymentPanel } from './payment-panel'

export async function AdminPayments() {
  const session = await requirePageSession('admin')
  const owner = session.permissions.includes('owner')
  const canFinance = owner || session.permissions.includes('finance')
  const canOperate = owner || session.permissions.includes('operations')
  return <div className="lysto-finance space-y-5">
    <div><h1 className="text-2xl font-bold">Gestión de pagos</h1>
      <p className="mt-2 text-slate-600">Cobros, comisiones, devoluciones y cancelaciones de los servicios.</p></div>
    <nav aria-label="Secciones de pagos">
      <a href="#cobros">Pagos</a>
      {canFinance && <a href="#solicitud">Solicitar cobro</a>}
      <a href="#casos">{canFinance ? 'Cambios y devoluciones' : 'Cambios y cancelaciones'}</a>
    </nav>
    <section id="cobros"><PaymentPanel role="admin" /></section>
    {canFinance ? <section id="solicitud"><AdminChargePanel actorKey={session.profileId} /></section> : null}
    <section id="casos">
      <FinancialExceptionsPanel canFinance={canFinance} canOperate={canOperate} actorKey={session.profileId} />
    </section>
  </div>
}
