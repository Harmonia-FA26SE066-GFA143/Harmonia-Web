import { sessionDraftPrefix } from '@/lib/auth/session'

/**
 * The Mass the Choir Director last chose on a page of "Hoạt động ca đoàn", kept for this tab so the next page of the
 * area opens on it (owner 2026-12-19). A session draft: it goes with sign-out.
 */
const key = `${sessionDraftPrefix}picked-program`

export function rememberedProgramId(): string | undefined {
  try {
    return sessionStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

/** Keeps the Mass the director chose; none (they asked to see every Mass) forgets it. */
export function rememberProgram(id: string | null | undefined) {
  try {
    if (id) sessionStorage.setItem(key, id)
    else sessionStorage.removeItem(key)
  } catch {
    // Storage blocked: each page simply opens on its own default.
  }
}
