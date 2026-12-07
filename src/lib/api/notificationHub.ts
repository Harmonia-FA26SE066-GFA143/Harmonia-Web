import { HubConnectionBuilder, HubConnectionState } from '@microsoft/signalr'
import { useEffect, useRef, useState } from 'react'
import { env } from '@/config/env'
import { freshAccessToken, renewRefusedToken } from './client'

export type HubLiveStatus = 'connecting' | 'connected' | 'reconnecting'

/** Waits before each new attempt to connect the live hub; the last one repeats. */
const retryDelaysMs = [2_000, 5_000, 10_000, 30_000]

/**
 * Listens on the backend's SignalR hub (`/hubs/notifications`, Harmonia-BE NotificationHub) while the calling page is
 * open. `handlers` maps the `INotificationClient` method names (suffix included, e.g. `ReceiveDirectorNoteAsync`) to
 * what the page does with a push; a push should only invalidate cached queries, so the REST answers stay the single
 * source of truth. `resync` runs after a reconnect, when pushes may have been missed. Starts in `'connecting'` so a
 * page load never flashes an error, and retries (2, 5, 10, then every 30 seconds) until the page closes.
 * The handler names are read once; the handlers themselves may change on every render.
 */
export function useNotificationHub(handlers: Record<string, (payload: unknown) => void>, resync?: () => void): HubLiveStatus {
  const [status, setStatus] = useState<HubLiveStatus>('connecting')
  const latest = useRef({ handlers, resync })
  useEffect(() => {
    latest.current = { handlers, resync }
  })
  const [names] = useState(() => Object.keys(handlers))

  useEffect(() => {
    const connection = new HubConnectionBuilder()
      // Absolute: SignalR cannot resolve a relative URL outside a browser page (and the dev proxy keeps it same-origin).
      .withUrl(new URL(`${env.apiBaseUrl}/hubs/notifications`, location.href).href, { accessTokenFactory: freshAccessToken })
      .withAutomaticReconnect()
      .build()
    for (const name of names) connection.on(name, (payload: unknown) => latest.current.handlers[name]?.(payload))
    const resyncNow = () => latest.current.resync?.()
    let stopped = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    // `withAutomaticReconnect` covers a dropped connection only; a failed first start, or a reconnect that gave up
    // (onclose), is retried here so "đang thử lại" stays true. The pages still refresh on focus.
    const start = (attempt: number) => {
      if (stopped) return
      connection
        .start()
        .then(() => {
          if (stopped) return
          setStatus(connection.state === HubConnectionState.Connected ? 'connected' : 'reconnecting')
          // Pushes may have been missed while offline.
          if (attempt > 0) resyncNow()
        })
        .catch((error: unknown) => {
          if (stopped) return
          // SignalR wraps the negotiate HttpError in a plain error, so its status is only in the message. The next
          // attempt then uses the renewed token, or the page has gone to sign-in.
          if (String(error).includes("Status code '401'")) void renewRefusedToken()
          setStatus('reconnecting')
          clearTimeout(retryTimer)
          retryTimer = setTimeout(() => start(attempt + 1), retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)])
        })
    }
    connection.onreconnecting(() => {
      if (!stopped) setStatus('reconnecting')
    })
    connection.onreconnected(() => {
      if (stopped) return
      setStatus('connected')
      resyncNow()
    })
    connection.onclose(() => {
      if (stopped) return
      setStatus('reconnecting')
      clearTimeout(retryTimer)
      retryTimer = setTimeout(() => start(1), retryDelaysMs[0])
    })

    start(0)
    return () => {
      stopped = true
      clearTimeout(retryTimer)
      void connection.stop().catch(() => undefined)
    }
  }, [names])

  return status
}
