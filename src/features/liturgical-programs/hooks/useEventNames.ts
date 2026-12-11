import { useCatalogOptions, type CatalogOption } from '@/features/system-categories'
import type { LiturgicalEvent } from '../types'

const byId = (options: CatalogOption[]) => new Map(options.map((option) => [option.value, option.label]))

/**
 * Names of the catalog entries an event refers to: the lookups (active entries) first, else the name the event itself
 * carries (B81, BE 7ee2b80: `LiturgicalEventDto` names, kept when the entry was switched off). `eventName` labels an event by its title, else by its Mass or ceremony type, which the backend
 * requires one of.
 */
export function useEventNames() {
  const names = {
    season: byId(useCatalogOptions('seasons')),
    massType: byId(useCatalogOptions('massTypes')),
    ceremonyType: byId(useCatalogOptions('ceremonyTypes')),
    category: byId(useCatalogOptions('eventCategories')),
  }
  const name = (kind: keyof typeof names, event: LiturgicalEvent) => {
    const id = event[`${kind}Id`]
    return id ? (names[kind].get(id) ?? event.names?.[kind]) : undefined
  }
  const eventName = (event: LiturgicalEvent) =>
    event.title || name('massType', event) || name('ceremonyType', event) || 'Lễ'
  return { name, eventName }
}
