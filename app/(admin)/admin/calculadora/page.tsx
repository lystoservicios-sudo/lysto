import { PricingCalculator } from '@/components/pricing/pricing-calculator'
import { requirePageSession } from '@/lib/auth/session'
import { adminCustomers, adminCustomerDetail, adminCustomerLabel } from '@/lib/operations/admin-console'
import { notFound } from 'next/navigation'
import { z } from 'zod'

export default async function Page({ searchParams }: { searchParams: Promise<{ customerId?: string }> }) {
  const session = await requirePageSession('admin')
  const canOperations = session.permissions.some((permission) =>
    ['owner', 'operations'].includes(permission)
  )
  const canFinance = session.permissions.some((permission) =>
    ['owner', 'finance'].includes(permission)
  )
  if (!canOperations && !canFinance) notFound()
  if (!canOperations) return <PricingCalculator canFinance canOperations={false} />
  const { customerId } = await searchParams
  if (customerId && !z.string().uuid().safeParse(customerId).success) notFound()
  const page = await adminCustomers(session, { pageSize: 100 })
  const customers = page.items.map(({ id, nickname }) => ({ id, nickname }))
  if (customerId && !customers.some(customer => customer.id === customerId)) {
    const record = await adminCustomerDetail(session, customerId)
    if (!record) notFound()
    customers.unshift({ id: record.customer.id, nickname: adminCustomerLabel(record.profile) })
  }
  return <PricingCalculator key={customerId} canFinance={canFinance} canOperations customers={customers}
    initialCustomerId={customerId} hasOlderCustomers={Boolean(page.nextCursor)} />
}
