import { useEffect, useRef } from 'react'
import { isJsdomEnv } from '@/shared/motion'

/** The part of Google Identity Services (https://developers.google.com/identity/gsi/web) used here. */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (config: { client_id: string; callback: (response: { credential?: string }) => void }) => void
      renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleIdentity
  }
}

const scriptUrl = 'https://accounts.google.com/gsi/client'
let loading: Promise<GoogleIdentity> | undefined
// Keep GSI initialized at most once per (window.google, clientId) across SPA remounts so re-initializing never
// tears down in-flight button iframes (`Cannot read properties of undefined (reading 'P')`).
const initializedClient = new WeakMap<GoogleIdentity, string>()
let activeCredentialHandler: ((idToken: string) => void) | undefined

function readyGoogleIdentity(): GoogleIdentity | undefined {
  return window.google?.accounts?.id ? window.google : undefined
}

/** Loads the Google Identity Services script once per page; a failed load can be tried again. */
function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const existing = readyGoogleIdentity()
  if (existing) return Promise.resolve(existing)
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = scriptUrl
    script.async = true
    script.onload = () => {
      const loaded = readyGoogleIdentity()
      if (loaded) resolve(loaded)
      else {
        loading = undefined
        reject(new Error('Google Identity Services missing'))
      }
    }
    script.onerror = () => {
      loading = undefined
      script.remove()
      reject(new Error('Google Identity Services did not load'))
    }
    document.head.append(script)
  })
  return loading
}

export interface GoogleSignInButtonProps {
  /** OAuth client id (type Web); the backend must accept tokens issued for it (`Google__ClientIds`). */
  clientId: string
  /** Receives the ID token Google returned for the chosen account. */
  onCredential: (idToken: string) => void
  /** Prevents a second Google sign-in while either sign-in flow is already being processed. */
  disabled?: boolean
  width?: number
}

/**
 * Google's own "Sign in with Google" button. Nothing is shown while the script loads or when it cannot load; the
 * email and password form stays usable either way.
 */
export function GoogleSignInButton({ clientId, onCredential, disabled = false, width = 400 }: Readonly<GoogleSignInButtonProps>) {
  const container = useRef<HTMLDivElement>(null)
  // The latest handler, so the button is not rendered again when the parent re-renders.
  const handler = useRef(onCredential)
  useEffect(() => {
    handler.current = onCredential
  })

  useEffect(() => {
    let active = true
    let observer: ResizeObserver | undefined
    let rafId = 0
    const dispatchCredential = (idToken: string) => handler.current(idToken)
    activeCredentialHandler = dispatchCredential

    loadGoogleIdentity()
      .then((google) => {
        const el = container.current
        if (!active || !el) return
        const id = google.accounts.id
        if (initializedClient.get(google) !== clientId) {
          id.initialize({
            client_id: clientId,
            callback: ({ credential }) => credential && activeCredentialHandler?.(credential),
          })
          initializedClient.set(google, clientId)
        }
        let lastWidth = 0
        // GIS takes 200–400px. Prefer untransformed `clientWidth` over `getBoundingClientRect().width` so entrance
        // scale animations (StaggerGroup) do not trigger a spurious second renderButton that breaks GSI's iframe.
        const render = () => {
          if (!active) return
          const availableWidth = Math.floor(el.clientWidth || el.getBoundingClientRect().width)
          if (availableWidth > 0 && availableWidth < 200) {
            el.replaceChildren()
            lastWidth = 0
            return
          }
          // 0 means not laid out (jsdom): fall back to the requested width.
          const targetWidth = Math.min(400, availableWidth || width)
          if (targetWidth === lastWidth) return
          lastWidth = targetWidth
          el.replaceChildren()
          id.renderButton(el, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'signin_with',
            shape: 'rectangular',
            locale: 'vi',
            width: targetWidth,
          })
        }
        render()
        if (typeof ResizeObserver !== 'undefined') {
          const scheduleRender = () => {
            if (isJsdomEnv()) {
              render()
              return
            }
            if (rafId !== 0) cancelAnimationFrame(rafId)
            rafId = requestAnimationFrame(() => {
              rafId = 0
              render()
            })
          }
          observer = new ResizeObserver(scheduleRender)
          observer.observe(el)
        }
      })
      .catch(() => {
        // Blocked or offline: the button stays hidden.
      })
    return () => {
      active = false
      if (rafId !== 0) cancelAnimationFrame(rafId)
      observer?.disconnect()
      if (activeCredentialHandler === dispatchCredential) activeCredentialHandler = undefined
    }
  }, [clientId, width])

  return (
    <div
      ref={container}
      aria-busy={disabled}
      aria-disabled={disabled}
      inert={disabled}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: 44,
        colorScheme: 'light',
        opacity: disabled ? 0.6 : 1,
      }}
    />
  )
}
