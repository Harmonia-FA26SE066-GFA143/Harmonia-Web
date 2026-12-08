import { createContext, use } from 'react'

/**
 * Provided by `FormDrawer`: the user's first edit in a Harmonia `Form` inside the drawer calls it, so closing asks before
 * discarding the input (form-input audit #1). `setFieldsValue` by code does not count; callers mark those themselves.
 */
export const FormEditedContext = createContext<(() => void) | undefined>(undefined)

/**
 * For a button inside a `FormDrawer` that writes the form in code (`setFieldValue`, which fires no `onValuesChange`):
 * call the returned function after writing, so the drawer re-reads its dirty state and asks before the page is left.
 */
export const useMarkFormEdited = () => use(FormEditedContext) ?? (() => undefined)
