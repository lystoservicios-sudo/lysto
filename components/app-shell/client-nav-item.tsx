import Link from 'next/link'
import { House, LayoutGrid, MoreHorizontal, Plus, Wrench } from 'lucide-react'

type ClientNavigationIcon = 'grid' | 'services' | 'plus' | 'home' | 'more'

const icons = {
  grid: LayoutGrid,
  home: House,
  plus: Plus,
  services: Wrench,
  more: MoreHorizontal
} as const

export function ClientNavItem({
  label,
  href,
  icon,
  active,
  primary = false
}: {
  label: string
  href: string
  icon: ClientNavigationIcon
  active: boolean
  primary?: boolean
}) {
  const Icon = icons[icon]
  const accessibleLabel = primary ? 'Pedir un servicio' : label

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      aria-label={accessibleLabel}
      data-primary={primary || undefined}
      className="client-destination"
    >
      <span className="client-destination-icon" aria-hidden="true"><Icon size={22} strokeWidth={active || primary ? 2.25 : 1.85} /></span>
      <span>{label}</span>
    </Link>
  )
}
