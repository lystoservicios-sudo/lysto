import { LiveProfessionalJobs } from '@/components/pro/live-professional'
import { professionalToday } from '@/components/pro/professional-day'
import { requirePageSession } from '@/lib/auth/session'
import { listProfessionalJobsLive } from '@/lib/professional/live-model'

export default async function Page({
  searchParams = Promise.resolve({})
}: {
  searchParams?: Promise<{ cursor?: string; estado?: string }>
}) {
  const { cursor, estado } = await searchParams
  const page = await listProfessionalJobsLive(await requirePageSession('professional'), {
    pageSize: 100,
    ...(cursor ? { cursor } : {})
  })
  return (
    <LiveProfessionalJobs key={cursor ?? 'first'} jobs={page.items} today={professionalToday()}
      initialFilter={estado} previousPage={Boolean(cursor)} nextCursor={page.nextCursor} />
  )
}
