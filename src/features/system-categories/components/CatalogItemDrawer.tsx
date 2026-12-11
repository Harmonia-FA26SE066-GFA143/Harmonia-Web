import { Input, Switch, type InputRef } from 'antd'
import { useRef, type ReactNode } from 'react'
import type { CatalogEntry } from '../types'
import { Form, FormDrawer } from '@/shared/ui'

export interface CatalogItemDrawerProps<T extends CatalogEntry, V> {
  open: boolean
  /** Entry being edited; absent when adding a new one. */
  item?: T
  /** Drawer titles, e.g. { create: 'Thêm kỹ năng', edit: 'Chỉnh sửa kỹ năng' }. */
  titles: { create: string; edit: string }
  nameLabel: string
  /** Harmonia-BE validators: 50 for most catalogs, 100 for liturgical seasons. */
  nameMax: number
  /** Shown under the name, e.g. when the backend reports it is taken. */
  nameError?: string
  /** Names of the catalog's other entries, switched-off ones included, to say a duplicate before saving (audit C-7). */
  takenNames?: string[]
  /** Fields after the name, e.g. the description or the season dates. */
  fields: ReactNode
  saving?: boolean
  onSubmit: (values: V) => void
  onCancel: () => void
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** Add/edit form of a catalog entry: name, the catalog's own fields, and whether the entry is in use. */
export function CatalogItemDrawer<T extends CatalogEntry, V extends { name: string }>({
  open,
  item,
  titles,
  nameLabel,
  nameMax,
  nameError,
  takenNames = [],
  fields,
  saving = false,
  onSubmit,
  onCancel,
}: Readonly<CatalogItemDrawerProps<T, V>>) {
  const nameRef = useRef<InputRef>(null)
  return (
    <FormDrawer
      open={open}
      title={item ? titles.edit : titles.create}
      okText={item ? 'Lưu thay đổi' : 'Thêm'}
      initialFocusRef={nameRef}
      okButtonProps={{ htmlType: 'submit', loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onCancel={onCancel}
      destroyOnHidden
      drawerRender={(dom) => (
        // Unmounted on close (destroyOnHidden): each opening gets a fresh form store seeded from `item`.
        <Form<V>
          layout="vertical"
          initialValues={item ?? { isActive: true }}
          onFinish={(values) => onSubmit({ isActive: true, ...values, name: values.name.trim() } as V)}
        >
          {dom}
        </Form>
      )}
    >
      <Form.Item
        label={nameLabel}
        name="name"
        validateStatus={nameError ? 'error' : undefined}
        help={nameError}
        rules={[
          { required: true, whitespace: true, message: `Vui lòng nhập ${lowerFirst(nameLabel)}.` },
          { max: nameMax, message: `${nameLabel} tối đa ${nameMax} ký tự.` },
          // LOOKUP_NAME_DUPLICATE (LookupService.cs:95) compares the whole catalog; case is ignored here as the
          // database collation usually does.
          {
            validator: (_, value?: string) => {
              const name = value?.trim().toLocaleLowerCase('vi')
              return name && takenNames.some((taken) => taken.trim().toLocaleLowerCase('vi') === name)
                ? Promise.reject(new Error(`Đã có ${lowerFirst(nameLabel.replace(/^Tên /, ''))} cùng tên trong danh mục.`))
                : Promise.resolve()
            },
          },
        ]}
        extra={`Tối đa ${nameMax} ký tự.`}
      >
        <Input ref={nameRef} />
      </Form.Item>
      {fields}
      {item && (
        <Form.Item
          label="Đang sử dụng"
          name="isActive"
          valuePropName="checked"
          extra="Mục ngừng dùng vẫn được giữ lại nhưng không còn hiện trong các danh sách chọn. Nơi đang dùng mục này, chẳng hạn một lễ nháp, phải chọn mục khác trước khi lưu hoặc công bố."
        >
          <Switch />
        </Form.Item>
      )}
    </FormDrawer>
  )
}
