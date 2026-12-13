import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import dayjs from 'dayjs'
import 'dayjs/locale/vi'
import updateLocale from 'dayjs/plugin/updateLocale'
import { useState, type ReactNode } from 'react'
import { ApiError } from '@/lib/api/errors'
import { highlightSavedRow, isJsdomEnv, savedId } from '@/shared/motion'
import { BackgroundTaskProvider } from '@/shared/tasks/BackgroundTasks'
import { NeumeSpinner } from '@/shared/ui'
import { theme } from './theme'

// Vietnamese month/day names for Ant Design date pickers and dayjs formatting.
dayjs.locale('vi')
// The parish says "Chúa Nhật", not the civil "chủ nhật" of the locale; spelled as in rehearsalFormat.ts.
dayjs.extend(updateLocale)
dayjs.updateLocale('vi', { weekdays: ['Chúa Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'] })

const jsdomNoMotionTheme = { ...theme, token: { ...theme.token, motion: false } }

export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
  const resolvedTheme = isJsdomEnv() ? jsdomNoMotionTheme : theme
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Every successful save washes the row it touched once (shared/motion/savedRow).
        mutationCache: new MutationCache({ onSuccess: (data, variables) => highlightSavedRow(savedId(data, variables)) }),
        // A 4xx answer (validation, permission, not found) would fail the same way again; retry only the rest.
        defaultOptions: {
          queries: {
            retry: (failures, error) =>
              failures < 3 &&
              !(error instanceof ApiError && error.status < 500),
          },
        },
      }),
  )

  return (
    // The neume ring replaces Ant Design's spinning circle in buttons and loading areas (owner 2026-11-04).
    <ConfigProvider
      theme={resolvedTheme}
      locale={viVN}
      button={{ loadingIcon: <NeumeSpinner size={14} /> }}
      spin={{ indicator: <NeumeSpinner size={24} /> }}
    >
      {/* AntApp gives message/notification/modal access to theme context */}
      <AntApp>
        <QueryClientProvider client={queryClient}>
          {/* Above the router: a task keeps running and keeps its result while pages change. */}
          <BackgroundTaskProvider>{children}</BackgroundTaskProvider>
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}
