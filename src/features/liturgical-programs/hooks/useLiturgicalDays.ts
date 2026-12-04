import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listLiturgicalDays, syncLiturgicalDays } from '../api/liturgicalDaysApi'

const daysKey = ['liturgical-days'] as const

/**
 * The days of a range by date; they change only through a sync or a renamed day, often by someone else, so they are
 * read again after an hour instead of never (audit G7).
 */
export function useLiturgicalDays(fromDate: string, toDate: string) {
  return useQuery({
    queryKey: [...daysKey, fromDate, toDate],
    queryFn: async () => new Map((await listLiturgicalDays(fromDate, toDate)).map((day) => [day.date, day])),
    staleTime: 60 * 60_000,
  })
}

export function useSyncLiturgicalDays() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (year: number) => syncLiturgicalDays(year),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: daysKey }),
  })
}
