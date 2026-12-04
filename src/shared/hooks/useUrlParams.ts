import { useLocation, useSearchParams } from 'react-router'

/**
 * List filters and page kept in the query string, so Back, reload and a shared link return to them (like `useUrlTab`
 * for one tab). A value equal to its default is left out of the URL. `set` patches several keys in one history entry,
 * replacing it, so typing in a search box does not fill the history; router state is kept.
 */
export function useUrlParams<K extends string>(defaults: Readonly<Record<K, string>>) {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const values = Object.fromEntries(
    (Object.keys(defaults) as K[]).map((key) => [key, params.get(key) ?? defaults[key]]),
  ) as Record<K, string>
  const set = (patch: Partial<Record<K, string | undefined>>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const key of Object.keys(patch) as K[]) {
          const value = patch[key]
          if (value === undefined || value === defaults[key]) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true, state },
    )
  return [values, set] as const
}

/** A 1-based page number from the URL; anything else reads as the first page. */
export const pageFrom = (value: string) => Math.max(1, Math.trunc(Number(value)) || 1)
