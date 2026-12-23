// @vitest-environment node
import { expect, it, vi } from 'vitest'
import type { Session } from '@/lib/auth/session'
import { adminCustomers } from '@/lib/operations/admin-console'
import { parsePageInput } from '@/lib/data-access/pagination'

it('keeps the customer ID for detail links and pagination when profile IDs differ', async () => {
  const id = '10000000-0000-4000-8000-000000000001'
  const profileId = '20000000-0000-4000-8000-000000000001'
  const createdAt = '2026-10-16T15:00:00Z'
  const customers = [
    { id, profile_id: profileId, created_at: createdAt },
    { id: '10000000-0000-4000-8000-000000000002', profile_id: '20000000-0000-4000-8000-000000000002', created_at: createdAt }
  ]
  const client = {
    from: vi.fn((table: string) => ({
      select(_fields: string, options?: { head?: boolean }) {
        if (options?.head) return Promise.resolve({ count: customers.length })
        if (table === 'profiles') return { in: async () => ({
          data: [
            { id: profileId, first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.org' },
            { id: customers[1].profile_id, first_name: ' ', last_name: null, email: 'cliente@example.org' }
          ]
        }) }
        const query = { order: () => query, limit: async () => ({ data: customers }) }
        return query
      }
    }))
  }
  const session = { role: 'admin', profileId: 'operator', assuranceLevel: 'aal2', permissions: ['operations'], client } as unknown as Session
  const page = await adminCustomers(session, { pageSize: 1 })
  expect(page.items).toEqual([{ id, createdAt, nickname: 'Ana Pérez' }])
  expect(parsePageInput({ cursor: page.nextCursor }, 'admin-customers:operator').cursor).toEqual({ id, createdAt })
  const all = await adminCustomers(session)
  expect(all.items[1].nickname).toBe('cliente@example.org')
})
