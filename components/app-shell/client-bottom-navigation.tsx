'use client'

import { usePathname } from 'next/navigation'

import { isClientNavigationItemActive, clientNavigationItems } from './client-navigation'
import { ClientNavItem } from './client-nav-item'

export function ClientBottomNavigation() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Navegación principal del cliente"
      className="client-navigation"
    >
      <div className="client-navigation-items">
        {clientNavigationItems.map((item) => (
          <ClientNavItem
            key={item.id}
            {...item}
            active={isClientNavigationItemActive(pathname, item)}
          />
        ))}
      </div>
    </nav>
  )
}
