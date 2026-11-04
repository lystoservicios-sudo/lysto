import { notFound } from 'next/navigation'
import { BasePriceManager } from '@/components/pricing/base-price-manager'
import { requirePageSession } from '@/lib/auth/session'

export default async function Page() {
  const session = await requirePageSession('admin')
  if (!session.permissions.some(permission => ['owner', 'finance'].includes(permission))) notFound()
  return <BasePriceManager />
}
