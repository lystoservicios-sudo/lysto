import 'server-only'

import { ZodError } from 'zod'
import { requireAdminPermission, requireSecuritySession } from '@/lib/auth/session'
import { ApiError, apiErrorResponse } from '@/lib/http/api-error'
import { enforceRateLimit, RateLimitExceeded, rateLimitResponse, requestSubject } from '@/lib/security/rate-limit'

export async function locationRoute(request: Request, handler: () => Promise<Response>) {
  try {
    const session = await requireSecuritySession()
    if (session.role === 'admin') await requireAdminPermission('operations', session)
    else if (!['customer', 'professional'].includes(session.role)) throw new ApiError('forbidden')
    await enforceRateLimit('location', `${session.profileId}:${requestSubject(request)}`)
    return await handler()
  } catch (error) {
    if (error instanceof RateLimitExceeded) return rateLimitResponse(error)
    if (error instanceof ApiError || error instanceof ZodError || error instanceof SyntaxError) return apiErrorResponse(error)
    if (error instanceof Error && ['address_ambiguous', 'address_unresolved', 'outside_coverage'].includes(error.message))
      return apiErrorResponse(new ApiError('location_selection_required'))
    // Never log the query, provider payload, proof, or address.
    const cause = error instanceof Error ? error.message : ''
    console.warn('location_provider_unavailable', {
      reason: /^(?:georef_(?:unavailable|invalid_response)|geocoding_(?:not_configured|unavailable|invalid_response)|ors_geocoding_http_\d{3}|location_(?:proof_secret_required|storage_unavailable))$/.test(cause)
        ? cause : 'unknown'
    })
    return apiErrorResponse(new ApiError('service_unavailable'))
  }
}

