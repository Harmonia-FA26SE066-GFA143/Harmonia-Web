import { createContext } from 'react'

/**
 * Provided by `FormDrawer`: the user's first edit in a Harmonia `Form` inside the drawer calls it, so closing asks before
 * discarding the input (form-input audit #1). `setFieldsValue` by code does not count; callers mark those themselves.
 */
export const FormEditedContext = createContext<(() => void) | undefined>(undefined)
