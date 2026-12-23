import { createServerSupabaseClient } from '@/lib/supabase/server'
import { accountRedirect, accountResponse, checkAccountOrigin } from '@/lib/auth/account-response'
import { readTrustedRole } from '@/lib/auth/session-routing'

export async function POST(request: Request) {
  if (!checkAccountOrigin(request)) return accountResponse(new Response('Origen no permitido.',{status:403}))
  try {
    const client = await createServerSupabaseClient()
    const { data: { user }, error: identityError } = await client.auth.getUser()
    if (identityError && (identityError.name === 'AuthRetryableFetchError' || (identityError.status ?? 0) >= 500))
      return accountResponse(new Response('No pudimos verificar la sesión. Intentá nuevamente.', { status: 503 }))
    const role = readTrustedRole(user?.app_metadata)
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) return accountResponse(new Response('No pudimos cerrar la sesión. Intentá nuevamente.',{status:503}))
    const redirectTo = role === 'admin' || role === 'professional'
      ? '/equipo/login?logout=success'
      : '/login?logout=success'
    if (request.headers.get('accept')?.includes('application/json'))
      return accountResponse(Response.json({ redirectTo }))
    return accountRedirect(redirectTo)
  } catch { return accountResponse(new Response('No pudimos cerrar la sesión. Intentá nuevamente.',{status:503})) }
}
