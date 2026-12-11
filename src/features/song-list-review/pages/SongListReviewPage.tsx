import { Alert, App, Button, ConfigProvider, Flex, Typography } from 'antd'
import dayjs from 'dayjs'
import { useState, type ReactNode } from 'react'
import { generatePath, Link, useNavigate, useParams } from 'react-router'
import { readingTheme } from '@/app/theme'
import { paths } from '@/app/router/paths'
import {
  isSongListClosed,
  PreparationOverview,
  ProgramHeader,
  ProgramItemList,
  preparationItems,
  useEvent,
  useEventNames,
  usePreparationStatus,
  useSongCredits,
  type ProgramItem,
} from '@/features/liturgical-programs'
import { parseUtc } from '@/lib/api/dates'
import { StaffGlowDivider, StaggerGroup } from '@/shared/motion'
import { EmptyState, ErrorState, Icon, LostLeaf, PageHeader, PageSkeleton, SectionSkeleton } from '@/shared/ui'
import { colors, sections, spacing } from '@/styles/tokens'
import { ReviewForm } from '../components/ReviewForm'
import { SongMaterialsDrawer } from '../components/SongMaterialsDrawer'
import { useLatestSongList, useReviewSongList, useSongListVersions } from '../hooks/useSongListReview'
import { reviewErrorMessage } from '../songListReviewErrors'
import { nameList, reviewDecisionLabels, versionChanges, type ReviewDecision, type ReviewValues, type SongList, type SongListItem } from '../types'

const reviewBreadcrumb = (programId: string) => [
  { title: 'Cha xứ' },
  { title: <Link to={paths.priest.programs}>Lịch lễ</Link> },
  { title: programId ? <Link to={generatePath(paths.priest.programDetail, { programId })}>Chi tiết lễ</Link> : 'Chi tiết lễ' },
  { title: 'Duyệt danh sách bài hát' },
]

const at = (value?: string) => (value ? dayjs(parseUtc(value)).format('HH:mm DD/MM/YYYY') : undefined)

const confirmations: Record<ReviewDecision, { title: string; content: string; ok: string; done: string }> = {
  approve: {
    title: 'Duyệt danh sách bài hát?',
    content: 'Danh sách được khoá sau khi duyệt. Ca trưởng sẽ nhận thông báo.',
    ok: 'Duyệt',
    done: 'Đã duyệt danh sách bài hát.',
  },
  requestRevision: {
    title: 'Yêu cầu Ca trưởng sửa danh sách?',
    content: 'Ca trưởng sẽ nhận thông báo kèm nhận xét và gửi lại một phiên bản mới.',
    ok: 'Gửi yêu cầu sửa',
    done: 'Đã gửi yêu cầu sửa cho Ca trưởng.',
  },
  reject: {
    title: 'Từ chối danh sách bài hát?',
    content: 'Ca trưởng sẽ nhận thông báo kèm lý do và biên soạn một phiên bản mới.',
    ok: 'Từ chối',
    done: 'Đã từ chối danh sách bài hát.',
  },
}

/** Each state is a word and a shape, never colour alone. */
const listStates: Record<SongList['status'], { icon: ReactNode; label: string; color: string }> = {
  draft: { icon: <Icon name="edit" />, label: 'Bản nháp', color: colors.textMuted },
  submitted: { icon: <Icon name="history" />, label: 'Chờ Cha xứ duyệt', color: sections.attention.ink },
  approved: { icon: <Icon name="check-circle" />, label: 'Đã duyệt', color: colors.primary },
  needsRevision: { icon: <Icon name="edit" />, label: 'Đã yêu cầu chỉnh sửa', color: colors.textBody },
  rejected: { icon: <Icon name="close-circle" />, label: 'Đã từ chối', color: colors.textBody },
}

const decisionIcons: Record<ReviewDecision, ReactNode> = {
  approve: <Icon name="check-circle" />,
  requestRevision: <Icon name="edit" />,
  reject: <Icon name="close-circle" />,
}

function ListState({ list }: Readonly<{ list: SongList }>) {
  const state = listStates[list.status]
  const when = list.status === 'submitted' ? at(list.submittedAt) : at(list.decidedAt)
  return (
    <Flex align="center" gap={spacing.sm} wrap role="status">
      <span aria-hidden style={{ color: state.color, fontSize: 18, display: 'inline-flex' }}>
        {state.icon}
      </span>
      <Typography.Text style={{ fontWeight: 600, color: state.color }}>{state.label}</Typography.Text>
      <Typography.Text style={{ color: colors.textMuted }}>
        Phiên bản {list.version}
        {when && ` · ${list.status === 'submitted' ? 'gửi' : 'quyết định'} lúc ${when}`}
        {list.status === 'submitted' && list.version > 1 && ' · bản gửi lại sau lần xem xét trước'}
        {list.proposedByName && ` · Ca trưởng ${list.proposedByName} đề xuất`}
      </Typography.Text>
    </Flex>
  )
}

/** The decisions on one version and their notes; with earlier versions, headed by its number. */
function VersionDecisions({ list, headed }: Readonly<{ list: SongList; headed: boolean }>) {
  return (
    <section aria-label={`Phiên bản ${list.version}`}>
      {headed && <Typography.Text style={{ display: 'block', fontWeight: 600 }}>{`Phiên bản ${list.version}`}</Typography.Text>}
      {list.reviews.length === 0 ? (
        <Typography.Text style={{ color: colors.textMuted }}>Chưa có quyết định nào cho phiên bản này.</Typography.Text>
      ) : (
        <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {list.reviews.map((review, index) => (
            <li key={review.id} style={{ padding: `${spacing.sm}px 0`, borderTop: index > 0 ? `1px solid ${colors.border}` : undefined }}>
              <Flex align="center" gap={spacing.sm} wrap>
                <span aria-hidden style={{ display: 'inline-flex' }}>
                  {decisionIcons[review.decision]}
                </span>
                <Typography.Text style={{ fontWeight: 600 }}>{reviewDecisionLabels[review.decision]}</Typography.Text>
                <Typography.Text style={{ color: colors.textMuted }}>{at(review.reviewedAt)}</Typography.Text>
              </Flex>
              {review.notes && <Typography.Paragraph style={{ margin: `${spacing.xs}px 0 0`, maxWidth: '72ch' }}>“{review.notes}”</Typography.Paragraph>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** The versions before this one, newest first, read in one call (`…/versions`, BE 90af733). */
function EarlierVersions({ list }: Readonly<{ list: SongList }>) {
  const versions = useSongListVersions(list.eventId)
  const divider = { borderTop: `1px solid ${colors.border}`, paddingTop: spacing.md }
  if (versions.isPending) {
    return <Typography.Text style={{ ...divider, display: 'block', color: colors.textMuted }}>Đang tải các phiên bản trước…</Typography.Text>
  }
  if (versions.isError) {
    return (
      <Flex align="center" gap={spacing.sm} style={divider}>
        <Typography.Text type="danger">Không thể tải các phiên bản trước.</Typography.Text>
        <Button onClick={() => versions.refetch()} loading={versions.isFetching}>
          Thử lại
        </Button>
      </Flex>
    )
  }
  return versions.data
    .filter((version) => version.version < list.version)
    .map((version) => (
      <div key={version.id} style={divider}>
        <VersionDecisions list={version} headed />
      </div>
    ))
}

/** The decisions on this version and on every earlier one, newest first. */
function ReviewHistory({ list }: Readonly<{ list: SongList }>) {
  const earlier = Boolean(list.previousVersionId)
  return (
    <section className="hm-sheet-section" aria-labelledby="review-history-heading">
      <header className="hm-sheet-section__head">
        <h2 id="review-history-heading" className="hm-rubric">
          Lịch sử duyệt
        </h2>
      </header>
      <Flex vertical gap={spacing.md} className="priest-sheet__body">
        <VersionDecisions list={list} headed={earlier} />
        {earlier && <EarlierVersions list={list} />}
      </Flex>
    </section>
  )
}

/** Shared-cache button for a song's attachments: disables itself cleanly when the song has 0 files. */
function SongMaterialButton({ item, onOpen }: Readonly<{ item: ProgramItem; onOpen: () => void }>) {
  const credits = useSongCredits(item.songId)
  const empty = credits.data !== undefined && credits.data.materials === 0
  return (
    <Button
      icon={<Icon name="folder-open" />}
      disabled={empty}
      onClick={onOpen}
      aria-label={empty ? `Chưa có bản nhạc và tài liệu của ${item.title}` : `Xem bản nhạc và tài liệu của ${item.title}`}
    >
      {empty ? 'Chưa có tài liệu' : 'Bản nhạc'}
    </Button>
  )
}

/** Compact context for resubmitted lists: prior Priest note + added/removed song diff, sharing the versions cache. */
function RevisionContextBanner({ list }: Readonly<{ list: SongList }>) {
  const versions = useSongListVersions(list.eventId)
  const previous = versions.data?.find((version) => version.id === list.previousVersionId)
    ?? versions.data?.find((version) => version.version === list.version - 1)
  if (!previous) return null

  const previousNote = previous.reviews[0]?.notes
  const changes = versionChanges(previous.items, list.items)
  const diffLines = [
    changes.added.length > 0 && `Thêm: ${nameList(changes.added)}.`,
    changes.removed.length > 0 && `Bỏ: ${nameList(changes.removed)}.`,
    changes.moved.length > 0 && `Đổi phần: ${nameList(changes.moved)}.`,
  ].filter((line): line is string => Boolean(line))
  const diffSummary = changes.unchanged
    ? `Giữ nguyên các bài và phần phụng vụ của phiên bản ${previous.version}; chỉ đổi thứ tự hoặc ghi chú.`
    : `So với phiên bản ${previous.version}:`

  return (
    <Alert
      type="info"
      showIcon
      title={`Bản gửi lại (phiên bản ${list.version})`}
      description={
        <Flex vertical gap={spacing.xs}>
          <span>{diffSummary}</span>
          {diffLines.map((line) => (
            <span key={line}>{line}</span>
          ))}
          {previousNote && (
            <Typography.Text style={{ color: colors.textBody }}>
              Nhận xét lần trước: “{previousNote}”
            </Typography.Text>
          )}
        </Flex>
      }
    />
  )
}

/** Independent preparation items; the list's own status updates the review item as soon as a decision lands. */
function ReviewSteps({ eventId, date, list }: Readonly<{ eventId: string; date: string; list: SongList }>) {
  const status = usePreparationStatus(eventId)
  if (status.isPending) return <SectionSkeleton rows={2} label="Đang tải tiến trình chuẩn bị" />
  // One source with the program page: the preparation status (newest version, a draft included). Until it reloads
  // after a decision, the decided list's own status updates the review item at once.
  const decidedHere = list.status !== 'submitted' && status.data?.songListStatus === 'submitted'
  const songListStatus = decidedHere ? list.status : (status.data?.songListStatus ?? list.status)
  const items = preparationItems({ date, songListStatus, status: status.data, failed: status.isError, viewer: 'priest' })
  // One column: the aside is a third of the page wide (G3-07).
  return <PreparationOverview items={items} columns={1} />
}

/**
 * Priest: the song list the Choir Director submitted, read like a missal page (FE-17–FE-20, `/api/song-lists`): each
 * song in order with its place in the Mass, who wrote it, its materials and the Choir Director's note, the decision
 * history, and three actions while it waits: Duyệt, Yêu cầu sửa, Từ chối (POST review, Parish Priest only). After a
 * decision the page stays, so the preparation overview updates in place.
 */
export function SongListReviewPage() {
  const navigate = useNavigate()
  const { message, modal } = App.useApp()
  const { programId = '' } = useParams()
  const event = useEvent(programId)
  const latest = useLatestSongList(programId)
  const review = useReviewSongList()
  const { eventName, name } = useEventNames()
  const [viewing, setViewing] = useState<SongListItem>()

  const toProgram = () => navigate(generatePath(paths.priest.programDetail, { programId }))
  const backButton = (
    <Button icon={<Icon name="arrow-left" />} onClick={toProgram}>
      Về chi tiết lễ
    </Button>
  )

  if (event.isPending || latest.isPending) {
    return <PageSkeleton sections={2} />
  }

  const failed = event.isError || latest.isError
  const list = latest.data ?? undefined

  const handleReview = (values: ReviewValues) => {
    if (!list) return
    const { title, content, ok, done } = confirmations[values.decision]
    modal.confirm({
      title,
      content,
      okText: ok,
      okButtonProps: { danger: values.decision === 'reject' },
      cancelText: 'Quay lại',
      // Enter on a rejection must not send it.
      focusable: { autoFocusButton: values.decision === 'reject' ? 'cancel' : 'ok' },
      onOk: () =>
        review
          .mutateAsync({ id: list.id, values })
          .then(() => message.success(done))
          .catch((error: Error) => message.error(reviewErrorMessage(error, 'Không thể gửi quyết định. Vui lòng thử lại.'))),
    })
  }

  const breadcrumb = reviewBreadcrumb(programId)
  const byId = new Map(list?.items.map((item) => [item.id, item]))
  const items: ProgramItem[] = (list?.items ?? []).map(({ id, songId, slotName, songTitle, note }) => ({ id, songId, slotName, title: songTitle, note }))

  return (
    <>
      {event.data ? (
        <ProgramHeader
          title={eventName(event.data)}
          date={event.data.date}
          time={event.data.time}
          place={event.data.locationName}
          seasonName={name('season', event.data.seasonId)}
          breadcrumb={breadcrumb}
          actions={backButton}
        />
      ) : (
        <PageHeader title="Duyệt danh sách bài hát" breadcrumb={breadcrumb} extra={backButton} />
      )}
      {failed && (
        <ErrorState
          title="Không thể tải danh sách bài hát"
          onRetry={() => Promise.all([event.refetch(), latest.refetch()])}
          retrying={event.isFetching || latest.isFetching}
        />
      )}
      {!failed && !event.data && (
        <EmptyState
          icon={<LostLeaf width={180} />}
          title="Không tìm thấy lễ"
          description="Lễ không tồn tại hoặc đường dẫn không đúng."
        />
      )}
      {!failed && event.data && !list && (
        <EmptyState title="Chưa có danh sách bài hát" description="Ca trưởng chưa gửi danh sách bài hát cho lễ này." />
      )}
      {!failed && event.data && list && (
        // The list on the reading surface, the decision beside it (artifact PriestSongListReview).
        <div className="hm-split priest-review">
          <ConfigProvider theme={readingTheme}>
            <section className="hm-sheet-section priest-reading" aria-labelledby="review-list-heading">
              <header className="hm-sheet-section__head">
                <h2 id="review-list-heading" className="hm-rubric">{`Danh sách bài hát (${list.items.length} bài)`}</h2>
              </header>
              <div className="priest-sheet__body">
              <div style={{ paddingBottom: spacing.md }}>
                <ListState list={list} />
              </div>
              <StaffGlowDivider tone="gold" />
              <ProgramItemList
                items={items}
                showMaterials
                renderAction={(item) => <SongMaterialButton item={item} onOpen={() => setViewing(byId.get(item.id))} />}
              />
              </div>
            </section>
          </ConfigProvider>
          <aside className="dash-main" aria-label="Quyết định và tình hình chuẩn bị">
            <StaggerGroup as="div" className="dash-main" staggerMs={55}>
              {list.status === 'submitted' && list.version > 1 && Boolean(list.previousVersionId) && <RevisionContextBanner list={list} />}
              {/* No review once the event is cancelled or its Mass has begun (BE 61b3aa6). */}
              {list.status === 'submitted' &&
                (isSongListClosed(event.data) ? (
                  <Alert
                    type="warning"
                    showIcon
                    title={event.data.status === 'cancelled' ? 'Lễ đã bị hủy' : 'Thánh lễ đã bắt đầu'}
                    description={
                      event.data.status === 'cancelled'
                        ? 'Lễ đã bị hủy nên không thể phê duyệt danh sách bài hát.'
                        : 'Thánh lễ đã bắt đầu nên không thể phê duyệt danh sách bài hát.'
                    }
                  />
                ) : (
                  <ReviewForm saving={review.isPending} onSubmit={handleReview} />
                ))}
              <section className="hm-sheet-section priest-queue hm-paper" aria-labelledby="review-prep-heading">
                <header className="hm-sheet-section__head">
                  <h2 id="review-prep-heading" className="hm-rubric">
                    Tình hình chuẩn bị
                  </h2>
                </header>
                <div className="priest-sheet__body">
                  <ReviewSteps eventId={programId} date={event.data.date} list={list} />
                </div>
              </section>
              <ReviewHistory list={list} />
            </StaggerGroup>
          </aside>
          <SongMaterialsDrawer item={viewing} onClose={() => setViewing(undefined)} />
        </div>
      )}
    </>
  )
}
