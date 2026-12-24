import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  adminModules,
  calculateSplit,
  canAccessAdminModule,
  matchesSearch
} from '@/components/admin/admin-model'
import { ConnectedAdminAudit } from '@/components/admin/connected-admin-audit'
import { AdminWorkspace } from '@/components/admin/admin-ui'
import { CatalogConsole, LiveRecords, OperationsDashboard } from '@/components/admin/live-operations'

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/dashboard' }))
afterEach(cleanup)

it('shows Argentine audit time with seconds and a stable 24-hour clock', () => {
  const createdAt = '2026-10-14T03:01:09Z'
  const item = {
    id: '00000000-0000-4000-8000-000000000001', createdAt, actorProfileId: null,
    action: 'job.completed', entityType: 'job', entityId: null, metadata: {}
  }
  const { container } = render(<ConnectedAdminAudit initial={{ items: [item], total: 1, nextCursor: null }} />)
  const stamp = container.querySelector('time')
  expect(stamp?.getAttribute('datetime')).toBe(createdAt)
  expect(stamp?.textContent).toContain('00:01:09 (Argentina)')
})

const queue = {
  total: 3,
  items: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      entityType: 'request' as const,
      createdAt: '2026-09-12T12:00:00.000Z',
      status: 'pending_assignment',
      priority: 'high',
      assignedTo: null,
      nextAction: 'Asignar profesional',
      dueAt: '2020-01-01T00:00:00.000Z'
    }
  ]
}

describe('administrative UI', () => {
  it('has no production dependency on demo fixtures', () => {
    const files = [
      'components/admin/admin-details.tsx',
      'components/admin/admin-lists.tsx',
      'components/admin/admin-settings.tsx',
      'components/admin/live-operations.tsx'
    ]
    for (const file of files) {
      const source = readFileSync(join(process.cwd(), file), 'utf8')
      expect(source).not.toContain('@/lib/mock')
      expect(source.toLowerCase()).not.toContain('datos demo')
    }
  })

  it('searches without requiring accents or capitalization', () => {
    expect(matchesSearch('LUCIA', ['Lucía Fernández'])).toBe(true)
    expect(matchesSearch('Belgrano', ['Palermo'])).toBe(false)
  })

  it('keeps every non-detail module discoverable', () => {
    expect(
      new Set(adminModules.flatMap((group) => group.items.map(([, route]) => route))).size
    ).toBe(24)
    expect(canAccessAdminModule('calculadora', ['operations'])).toBe(true)
    expect(canAccessAdminModule('calculadora', ['finance'])).toBe(true)
    expect(canAccessAdminModule('profesionales/requisitos', ['operations'])).toBe(true)
    expect(canAccessAdminModule('solicitudes/nueva', ['operations'])).toBe(false)
    expect(canAccessAdminModule('solicitudes/nueva', ['operations', 'finance'])).toBe(true)
  })

  it('separates modules by operator permission', () => {
    expect(canAccessAdminModule('solicitudes', ['operations'])).toBe(true)
    expect(canAccessAdminModule('pagos', ['operations'])).toBe(false)
    expect(canAccessAdminModule('pagos', ['finance'])).toBe(true)
    expect(canAccessAdminModule('reclamos', ['finance'])).toBe(false)
    expect(canAccessAdminModule('configuracion', ['owner'])).toBe(true)
  })

  it('hides the operations queue report from finance-only operators', () => {
    expect(canAccessAdminModule('reportes', ['finance'])).toBe(false)
    expect(canAccessAdminModule('reportes', ['operations'])).toBe(true)
  })

  it('counts deadlines by instant and displays times in Buenos Aires', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-10-16T15:00:00Z'))
      const upcoming = { ...queue.items[0], dueAt: '2026-10-16T13:30:00-03:00' }
      render(<OperationsDashboard queue={{ items: [upcoming], total: 1 }} />)
      expect(screen.getByText('Plazo vencido').parentElement?.querySelector('strong')?.textContent).toBe('0')
      expect(screen.getByText(/vence .*13:30/)).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('only exposes permitted tools in the workspace', () => {
    render(
      <AdminWorkspace permissions={['operations']}>
        <p>Contenido</p>
      </AdminWorkspace>
    )
    fireEvent.click(screen.getByRole('button', { name: /Todas las herramientas/ }))
    expect(screen.getByRole('link', { name: 'Solicitudes' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Pagos' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Configuración' })).toBeNull()
  })

  it('renders real queue fields and pagination', () => {
    render(<OperationsDashboard queue={queue} nextHref="/admin/dashboard?cursor=next" />)
    expect(screen.getByText('Asignar profesional')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByText('Ver siguientes registros').getAttribute('href')).toContain(
      'cursor=next'
    )
    expect(screen.queryByText(/demo/i)).toBeNull()
  })

  it('orders urgent decisions, toggles a local filter and does not count all requests as unassigned work', () => {
    const regular = { ...queue.items[0], entityType: 'job' as const, id: 'later', dueAt: null,
      status: 'confirmed', nextAction: 'Seguir trabajo', priority: 'normal', assignedTo: 'assigned' }
    render(<OperationsDashboard queue={{ total: 25, items: [regular, queue.items[0]] }} />)
    expect(screen.getAllByRole('link', { name: 'Abrir' })[0].getAttribute('href')).toBe('/admin/solicitudes/' + queue.items[0].id)
    expect(screen.getByText('Sin asignar').parentElement?.querySelector('strong')?.textContent).toBe('0')
    const urgent = screen.getByRole('button', { name: /Prioridad alta/ })
    fireEvent.click(urgent)
    expect(screen.queryByText('Seguir trabajo')).toBeNull()
    expect(screen.getByText('Asignar profesional')).toBeTruthy()
    fireEvent.click(urgent)
    expect(screen.getByText('Seguir trabajo')).toBeTruthy()
  })

  it('filters tools without empty categories and closes on a current-page link', () => {
    render(<AdminWorkspace permissions={['owner']}><p>Contenido</p></AdminWorkspace>)
    fireEvent.click(screen.getByRole('button', { name: /Todas las herramientas/ }))
    fireEvent.change(screen.getByLabelText('Buscar herramienta'), { target: { value: 'calculadora' } })
    expect(screen.getByRole('link', { name: 'Calculadora' }).getAttribute('href')).toBe('/admin/calculadora')
    expect(screen.queryByRole('heading', { name: 'Calidad' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Buscar herramienta'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('link', { name: 'Inicio' }))
    expect(screen.queryByLabelText('Buscar herramienta')).toBeNull()
  })

  it('shows visit dates and local status labels instead of leading with the full database id', () => {
    const id = '97228e60-d7a2-48a0-a04d-ba4125a6592f'
    render(<LiveRecords title="Trabajos" description="Visitas" rows={[{ id, status: 'technician_on_way',
      scheduledDate: '2027-02-15', timeWindow: '10:00 – 12:00' }]} href={value => '/admin/trabajos/' + value} />)
    expect(screen.getByText(/15\/02\/2027/)).toBeTruthy()
    expect(screen.getByText('Técnico en camino')).toBeTruthy()
    expect(screen.queryByText(id)).toBeNull()
    expect(screen.getByRole('link', { name: 'Abrir' }).getAttribute('href')).toBe('/admin/trabajos/' + id)
  })

  it('surfaces customer-submitted quotes in the existing admin requests inbox', () => {
    const source = readFileSync(join(process.cwd(), 'app/(admin)/admin/solicitudes/page.tsx'), 'utf8')
    expect(source).toContain('SavedQuotes')
    expect(source).toContain('internal')
  })

  it('renders a safe empty catalog state', () => {
    render(<CatalogConsole title="Servicios" rows={[]} />)
    expect(screen.getByText('No hay elementos configurados.')).toBeTruthy()
  })

  it('calculates the split and clamps invalid commissions', () => {
    expect(calculateSplit(35000, 18)).toEqual({ fee: 6300, professional: 28700 })
    expect(calculateSplit(100, 150)).toEqual({ fee: 100, professional: 0 })
    expect(calculateSplit(-20, 18)).toEqual({ fee: 0, professional: 0 })
  })
})
