import { LiveProfessionalDashboard } from '@/components/pro/live-professional'
import { professionalToday } from '@/components/pro/professional-day'
import { requireProfessionalWorkspaceSession } from '@/lib/auth/session'
import {
  listProfessionalJobsLive,
  readProfessionalLiveProfile
} from '@/lib/professional/live-model'

export default async function Page({ searchParams }: { searchParams?: Promise<{ conexion?: string }> }) {
  const session = await requireProfessionalWorkspaceSession()
  const pending = session.professionalStatus !== 'approved' || !session.professionalEligible
  const passwordChange = await session.client.rpc('professional_password_change_ready')
  const [profile, jobs] = await Promise.all([
    readProfessionalLiveProfile(session),
    pending ? Promise.resolve({ items: [], nextCursor: null }) : listProfessionalJobsLive(session, { pageSize: 100 })
  ])
  const connection = (await searchParams)?.conexion
  return (
    <LiveProfessionalDashboard
      name={profile.first_name}
      rating={profile.rating_avg}
      jobs={jobs.items}
      today={professionalToday()}
      connection={connection === 'actualizada' || connection === 'cancelada' ? connection : undefined}
      hasOlderJobs={Boolean(jobs.nextCursor)}
      pending={pending}
      canChangePassword={!passwordChange.error && passwordChange.data === true}
    />
  )
}
