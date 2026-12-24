import Link from 'next/link'
import { CalendarDays, ClipboardList, CreditCard, House, MoreHorizontal } from 'lucide-react'

const destinations = [
  { href: '/pro/dashboard', label: 'Inicio', icon: House },
  { href: '/pro/trabajos', label: 'Trabajos', icon: ClipboardList },
  { href: '/pro/agenda', label: 'Agenda', icon: CalendarDays },
  { href: '/pro/pagos', label: 'Cobros', icon: CreditCard },
  { href: '/pro/mas', label: 'Más', icon: MoreHorizontal }
] as const

function currentSection(pathname: string) {
  if (pathname.startsWith('/pro/equipos/')) return '/pro/trabajos'
  if (pathname === '/pro/mercadopago') return '/pro/pagos'
  return destinations.find(item => pathname === item.href || pathname.startsWith(item.href + '/'))?.href ?? '/pro/mas'
}

export function ProfessionalNavigation({ pathname, detail = false, blocked = false }: {
  pathname: string
  detail?: boolean
  blocked?: boolean
}) {
  const active = currentSection(pathname)
  return <nav className="pro-bottom-nav" data-detail={detail || undefined}
    aria-label={detail ? 'Navegación profesional' : 'Navegación profesional móvil'}>
    {destinations.map(({ href, label, icon: Icon }) => (
      <Link key={href} href={href} aria-current={href === active ? 'page' : undefined}
        aria-disabled={blocked || undefined} onClick={event => { if (blocked) event.preventDefault() }}>
        <Icon size={21} aria-hidden="true" /><span>{label}</span>
      </Link>
    ))}
  </nav>
}
