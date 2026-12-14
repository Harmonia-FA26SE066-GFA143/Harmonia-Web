import { HubConnectionBuilder, HubConnectionState } from '@microsoft/signalr'
import { useEffect, useRef, useState } from 'react'
import { env } from '@/config/env'
import { freshAccessToken, renewRefusedToken } from './client'

export type HubLiveStatus = 'connecting' | 'connected' | 'reconnecting'

/** Waits before each new attempt to connect the live hub; the last one repeats. */
const retryDelaysMs = [2_000, 5_000, 10_000, 30_000]

type Handlers = Record<string, (payload: unknown) => void>

interface Listener {
  handle: (name: string, payload: unknown) => void
  resync: () => void
  setStatus: (status: HubLiveStatus) => void
}

/** The tab's one connection: the bell listens on every page, so a live page joins it instead of opening a second. */
let hub: ReturnType<typeof openHub> | undefined

function openHub() {
  const listeners = new Set<Listener>()
  const names = new Set<string>()
  let status: HubLiveStatus = 'connecting'
  const setStatus = (next: HubLiveStatus) => {
    status = next
    for (const listener of listeners) listener.setStatus(next)
  }
  const resyncNow = () => {
    for (const listener of listeners) listener.resync()
  }

  const connection = new HubConnectionBuilder()
    // Absolute: SignalR cannot resolve a relative URL outside a browser page (and the dev proxy keeps it same-origin).
    .withUrl(new URL(`${env.apiBaseUrl}/hubs/notifications`, location.href).href, { accessTokenFactory: freshAccessToken })
    .withAutomaticReconnect()
    .build()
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

  return {
    add(listener: Listener, wanted: string[]) {
      listeners.add(listener)
      listener.setStatus(status)
      for (const name of wanted) {
        if (names.has(name)) continue
        names.add(name)
        connection.on(name, (payload: unknown) => {
          for (const each of listeners) each.handle(name, payload)
        })
      }
    },
    /** True when nobody listens any more and the connection is closed. */
    remove(listener: Listener) {
      listeners.delete(listener)
      if (listeners.size > 0) return false
      stopped = true
      clearTimeout(retryTimer)
      void connection.stop().catch(() => undefined)
      return true
    },
  }
}

/**
 * Listens on the backend's SignalR hub (`/hubs/notifications`, Harmonia-BE NotificationHub) while the calling component
 * is mounted; every caller in the tab shares one connection. `handlers` maps the `INotificationClient` method names
 * (suffix included, e.g. `ReceiveDirectorNoteAsync`) to what the page does with a push; a push should only invalidate
 * cached queries, so the REST answers stay the single source of truth. `resync` runs after a reconnect, when pushes may
 * have been missed. Starts in `'connecting'` so a page load never flashes an error, and retries (2, 5, 10, then every 30
 * seconds) until the last caller leaves.
 * The handler names are read once; the handlers themselves may change on every render.
 */
export function useNotificationHub(handlers: Handlers, resync?: () => void): HubLiveStatus {
  const [status, setStatus] = useState<HubLiveStatus>('connecting')
  const latest = useRef({ handlers, resync })
  useEffect(() => {
    latest.current = { handlers, resync }
  })
  const [names] = useState(() => Object.keys(handlers))

  useEffect(() => {
    const listener: Listener = {
      handle: (name, payload) => latest.current.handlers[name]?.(payload),
      resync: () => latest.current.resync?.(),
      setStatus,
    }
    hub ??= openHub()
    const joined = hub
    joined.add(listener, names)
    return () => {
      if (joined.remove(listener) && hub === joined) hub = undefined
    }
  }, [names])

  return status
}
