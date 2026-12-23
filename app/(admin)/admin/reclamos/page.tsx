import { ConnectedSupportCases } from '@/components/admin/connected-support-cases'
import { requirePageSession } from '@/lib/auth/session'

export default async function Page({ searchParams }: { searchParams: Promise<{ caseId?: string }> }) {
  const { caseId } = await searchParams
  const session = await requirePageSession('admin')
  return <ConnectedSupportCases key={caseId ?? 'queue'} initialCaseId={caseId}
    canDecideWarranty={session.permissions.some(p => p === 'owner' || p === 'quality')} />
}
