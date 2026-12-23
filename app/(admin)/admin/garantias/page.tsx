import { ConnectedSupportCases } from '@/components/admin/connected-support-cases'
import { requirePageSession } from '@/lib/auth/session'

export default async function Page() {
  const session = await requirePageSession('admin')
  return <ConnectedSupportCases warranty canDecideWarranty={session.permissions.some(p => p === 'owner' || p === 'quality')} />
}
