import { App, Button, Drawer, Flex, type ButtonProps, type DrawerProps } from 'antd'
import { useCallback, useState, type ReactNode, type RefObject } from 'react'
import { component, spacing } from '@/styles/tokens'
import { withBodyClearance } from './drawerStyles'
import { FormEditedContext } from './formEdited'
import { CANCEL_LABEL } from './glossary'
import { LeaveGuard } from './LeaveGuard'

export type DrawerWidthTier = (typeof component.drawer)[keyof typeof component.drawer]

export interface FormDrawerProps
  extends Omit<DrawerProps, 'footer' | 'onClose' | 'mask' | 'maskClosable' | 'keyboard' | 'closable' | 'size'> {
  /** Standard tiers: 480 (sm), 640 (md), 720 (lg). Literal numbers kept only for gradual M5/M6 migration. */
  size?: DrawerWidthTier | (number & {})
  okText: ReactNode
  cancelText?: ReactNode
  okButtonProps?: ButtonProps
  cancelButtonProps?: ButtonProps
  /** Omitted when the drawer wraps a Form (`drawerRender`) and the action is its submit button. */
  onOk?: () => void
  onCancel: () => void
  /** Runs once the drawer has finished closing, e.g. to reset local state. */
  afterClose?: () => void
  /** Optional first editable input ref focused automatically when the drawer opens (G3-13). */
  initialFocusRef?: RefObject<{ focus?: () => void } | null>
  /**
   * Audit F-4: true when the user has typed or chosen something. Escape, × and Cancel then ask before discarding it;
   * a drawer left untouched still closes at once. Omitted, any edit in a Harmonia `Form` inside the drawer counts. Given,
   * it alone decides: pass it for state kept outside a `Form`, for values filled by code (`form.isFieldsTouched()` after
   * `setFields({ touched: true })`), or `() => false` where nothing typed is worth asking about.
   */
  isDirty?: () => boolean
}

/**
 * Right-docked create/edit drawer contract (R4.2, SYS-07, G3-13, G4-17):
 * - Always `placement="right"`, standard width tiers `480 | 640 | 720` (`component.drawer`).
 * - Flush-right `×` close & flush-left `title` (styled globally via `.ant-drawer-header-title`).
 * - `title` must match the opener button's action label (e.g. `"Thêm buổi tập"`).
 * - Body includes `24px` bottom padding & `scrollPaddingBottom` so the last field never clips under the sticky footer.
 *
 * Modal vs. Drawer vs. Dedicated Page decision matrix (`02-ux-architecture.md` §5.2):
 * - **Modal**: Single-decision confirmation, destructive action, or irreversible status lock (never multi-field forms).
 * - **Drawer (`FormDrawer` / `ViewDrawer`)**: Create/edit/inspect/pick flows (1–8 fields or secondary lookup) keeping parent context visible.
 * - **Dedicated Page**: Full-workspace multi-section authoring, split studio/chat, or deep hierarchical entities with URL shareability.
 */
export function FormDrawer({
  open,
  okText,
  cancelText = CANCEL_LABEL,
  okButtonProps,
  cancelButtonProps,
  onOk,
  onCancel,
  afterClose,
  afterOpenChange,
  initialFocusRef,
  placement = 'right',
  size = component.drawer.sm,
  styles,
  isDirty,
  ...props
}: Readonly<FormDrawerProps>) {
  const busy = Boolean(okButtonProps?.loading)
  const { modal } = App.useApp()
  // State, not a ref: the first edit re-renders the drawer so the leave guard below can turn on.
  const [edited, setEdited] = useState(false)
  const markEdited = useCallback(() => setEdited(true), [])
  const dirty = () => (isDirty ? isDirty() : edited)
  const requestCancel = () => {
    if (!dirty()) return onCancel()
    modal.confirm({
      title: 'Bỏ các thông tin vừa nhập?',
      content: 'Các thông tin vừa nhập chưa được lưu và sẽ không được giữ lại.',
      okText: 'Bỏ thông tin',
      okButtonProps: { danger: true },
      cancelText: 'Tiếp tục nhập',
      // Enter keeps the input: the safe choice is focused.
      focusable: { autoFocusButton: 'cancel' },
      onOk: onCancel,
    })
  }

  return (
    <FormEditedContext value={markEdited}>
    {/* Closing asks above; a menu link, Back or a reload ask here, with the same dirty check. Off while saving: a
        save that then opens another page (a new song) must not be stopped by its own drawer. */}
    <LeaveGuard when={Boolean(open) && !busy && dirty()} title="Rời khỏi trang?">
      Các thông tin vừa nhập chưa được lưu và sẽ không được giữ lại nếu rời trang.
    </LeaveGuard>
    <Drawer
      open={open}
      placement={placement}
      size={size}
      onClose={requestCancel}
      closable={busy ? false : { 'aria-label': 'Đóng ngăn' }}
      keyboard={!busy}
      mask={{ closable: false }}
      styles={withBodyClearance(styles)}
      afterOpenChange={(open) => {
        // Fires after the open motion, also when mounted with open={true}, and after the drawer's own panel focus.
        if (open) initialFocusRef?.current?.focus?.()
        else {
          setEdited(false)
          afterClose?.()
        }
        afterOpenChange?.(open)
      }}
      footer={
        <Flex justify="flex-end" gap={spacing.sm}>
          <Button disabled={busy} {...cancelButtonProps} onClick={requestCancel}>
            {cancelText}
          </Button>
          <Button type="primary" {...okButtonProps} onClick={onOk}>
            {okText}
          </Button>
        </Flex>
      }
      {...props}
    />
    </FormEditedContext>
  )
}
