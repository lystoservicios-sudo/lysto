import { ConnectedProfessionalSupport } from '@/components/pro/connected-professional-support'
import { requirePageSession } from '@/lib/auth/session'
import { listProfessionalJobsLive } from '@/lib/professional/live-model'

export default async function ProfessionalSupportPage({ searchParams }: { searchParams: Promise<{ jobId?: string }> }) {
  const session = await requirePageSession('professional')
  const { jobId } = await searchParams
  const page = await listProfessionalJobsLive(session, { pageSize: 100 }, jobId).catch(() => null)
  const jobs = page?.items.map(job => ({
    id: job.id,
    label: [job.issueLabel, job.scheduledDate?.split('-').reverse().join('/'), job.address].filter(Boolean).join(' · ')
  })) ?? []
  return <ConnectedProfessionalSupport key={`${session.profileId}:${jobId ?? ''}`} jobs={jobs}
    initialJobId={jobId} jobsUnavailable={!page} hasOlderJobs={!!page?.nextCursor} />
}
