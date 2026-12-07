'use client'

import type { ComponentType } from 'react'
import { Home, Trophy, UserRound, Users, Video } from 'lucide-react'
import { cn } from '@/lib/utils'
import { containerClass } from '@/components/ds'

export const AMBASSADOR_TABS = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'friends', label: 'Amis', icon: Users },
  { id: 'rewards', label: 'Paliers', icon: Trophy },
  { id: 'creator', label: 'Créateur', icon: Video },
  { id: 'profile', label: 'Profil', icon: UserRound },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: ComponentType<{ className?: string }> }>

export type AmbassadorTabId = (typeof AMBASSADOR_TABS)[number]['id']

interface AmbassadorTabsProps {
  active: AmbassadorTabId
  onChange: (tab: AmbassadorTabId) => void
  /** Tabs that need attention (a reward to claim), shown as a dot. */
  attention?: ReadonlyArray<AmbassadorTabId>
}

/**
 * Same pattern as the account navigation: a thumb-reachable bar fixed to the bottom
 * edge on phones, tabs under the page header from `md`.
 */
export function AmbassadorTabs({ active, onChange, attention = [] }: AmbassadorTabsProps) {
  return (
    <nav
      aria-label="Navigation de l'espace ambassadeur"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:static md:z-auto md:border-b md:border-t-0 md:bg-transparent md:pb-0 md:backdrop-blur-none"
    >
      <ul className={cn('grid grid-cols-5 md:flex md:gap-1', containerClass())}>
        {AMBASSADOR_TABS.map(({ id, label, icon: Icon }) => {
          const isActive = id === active
          return (
            <li key={id} className="md:contents">
              <button
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onChange(id)}
                className={cn(
                  'relative flex min-h-14 w-full flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors duration-150 ease-standard md:h-14 md:w-auto md:flex-row md:gap-2 md:px-4 md:text-sm',
                  isActive ? 'text-primary md:text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="relative">
                  <Icon className={cn('size-5 md:size-4', isActive && 'md:text-primary')} />
                  {attention.includes(id) ? (
                    <span className="absolute -right-1 -top-0.5 size-2 rounded-full bg-destructive" aria-label="À traiter" />
                  ) : null}
                </span>
                {label}
                {isActive ? <span className="absolute inset-x-4 -bottom-px hidden h-0.5 rounded-full bg-primary md:block" aria-hidden /> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
