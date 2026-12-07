import { useQuery } from '@tanstack/react-query'
import { listAllChoirMembers } from '../api/membersApi'

/**
 * Every active member profile across all pages (G2-03), for exact voice-part counts; with `eventId`, only the members of
 * the choirs serving that event, other directors' choirs included (B53).
 */
export function useAllChoirMembers(enabled = true, eventId?: string) {
  return useQuery({
    queryKey: eventId ? ['choir-members', 'all', 'event', eventId] : ['choir-members', 'all'],
    queryFn: () => listAllChoirMembers(eventId),
    enabled,
  })
}
