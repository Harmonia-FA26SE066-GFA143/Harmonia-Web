import { Alert, App, Button, Flex, Input, Radio, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { CountUp } from '@/shared/motion'
import { ErrorState, Form, LeaveGuard, SectionSkeleton } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { useCommentSubmission, useReviewSubmission, useScoreSubmission, useSubmission } from '../hooks/usePractice'
import { practiceErrorMessage } from '../practiceErrors'
import { formatDateTime } from '@/lib/api/dates'
import { formatDuration } from '../practiceFormat'
import { practiceStatusLabels, type ReviewResult, type ScoreIssue, type SubmissionScore } from '../types'

export interface ReviewPanelProps {
  /** The submission shown; the panel says to pick one without it. */
  submissionId?: string
  /** A first review started from the row: "Cần sửa" preselected, the comment starting at the moment heard. */
  initialResult?: ReviewResult
  initialComment?: string
  /** After a decision: the queue selects the next submission. */
  onDone: () => void
}

interface FormValues {
  result?: ReviewResult | 'keep'
  comment?: string
}

/** The comment without the moment mark the row fills in ("[0:12] "): a mark alone is not a comment. */
const commentWords = (value?: string) => value?.replace(/^\[\d+:\d{2}\]/, '').trim()

const resultOptions = [
  { value: 'passed', label: practiceStatusLabels.passed },
  { value: 'needsRevision', label: practiceStatusLabels.needsRevision },
]

const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

const issueKinds: Partial<Record<ScoreIssue['kind'], (amount: number) => string>> = {
  Flat: (amount) => `thấp ${decimal(amount)} nửa cung`,
  Sharp: (amount) => `cao ${decimal(amount)} nửa cung`,
  Rushing: (amount) => `nhanh ${Math.round(amount)}%`,
  Dragging: (amount) => `chậm ${Math.round(amount)}%`,
  WrongChord: (amount) => `sai ${Math.round(amount)}% hợp âm`,
  Stopped: (amount) => `dừng ${decimal(amount)} giây`,
}

/**
 * Below this share of the reference the score is low for what was not sung rather than for how it was sung (the backend
 * weighs it by the coverage since 886a94d), so it is not shown as a result. 30 is the Web's choice, not a backend rule.
 */
const minCoveragePercent = 30

/** A voice part worth naming; "P1", "Part 1" and "Track 1" are only numbers from the score file. */
const partName = (name?: string | null) => (name && !/^(p|part|track)\s*\d+$/i.test(name) ? name : undefined)

/** About the whole recording, so said as a warning above the stretches instead of with times. */
const isWholeRecording = ({ kind }: ScoreIssue) => kind === 'KeyShift' || kind === 'WrongPart'

/** Why this time has no AI comment (`aiCommentError`, BE 886a94d); the score itself is complete. */
const missingComment = (code?: string | null) => {
  if (code === 'AI_QUOTA_EXCEEDED') return 'Lần này không có nhận xét AI: đã hết lượt dùng AI.'
  return `Lần này không có nhận xét AI${code ? ': AI đang gián đoạn, vui lòng thử lại sau' : ''}.`
}

/** What to check before trusting the score: singing another part (costs points), or another key (costs none). */
function scoreWarnings({ coveragePercent, isTrackVoicePartUnknown, matchedTrackName, trackName, issues = [] }: SubmissionScore): string[] {
  const shift = issues.find(({ kind }) => kind === 'KeyShift')?.amount
  return [
    coveragePercent < minCoveragePercent &&
      // Of the assigned passage when there is one: the backend scores only its notes (PracticeAudioScorer.cs:146-155).
      `Bản thu chỉ khớp ${coveragePercent}% phần được chấm nên điểm thấp. Hãy nghe trực tiếp.`,
    isTrackVoicePartUnknown && 'Chưa xác định được bè trong bản nhạc, nên điểm có thể không theo đúng bè của ca viên.',
    matchedTrackName && `Có vẻ ca viên đang hát theo bè ${partName(matchedTrackName) ?? 'khác'}, không phải bè ${trackName}.`,
    shift && `Cả bản thu ${shift > 0 ? 'cao' : 'thấp'} hơn bản mẫu ${decimal(Math.abs(shift))} nửa cung. Điểm không bị trừ vì lệch tông.`,
  ].filter((text): text is string => Boolean(text))
}

/** The scores behind the total, by what was recorded (an older backend sends no kind and scored singing only). */
const scoreParts = (result: SubmissionScore) =>
  result.recordingKind === 'Instrument'
    ? ` · hợp âm ${result.chordScore} · nhịp ${result.rhythmScore} · chơi được ${result.coveragePercent}% bản mẫu`
    : ` · cao độ ${result.pitchScore} · nhịp ${result.rhythmScore} · hát được ${result.coveragePercent}% giai điệu${partName(result.trackName) ? ` · bè ${result.trackName}` : ''}`

/** "00:12–00:18: thấp 0,5 nửa cung" (BE gives semitones); an unknown kind keeps the times only. */
const issueText = (issue: ScoreIssue) =>
  `${formatDuration(Math.floor(issue.startSeconds))}–${formatDuration(Math.ceil(issue.endSeconds))}${issueKinds[issue.kind] ? `: ${issueKinds[issue.kind]?.(issue.amount)}` : ''}`

/**
 * Advisory score against the assignment's MIDI reference (BE 5dc9d03), asked for on demand since the server analyses
 * the audio each time; it is not stored and does not decide the result.
 */
function AutoScore({ submissionId }: Readonly<{ submissionId: string }>) {
  const score = useScoreSubmission()
  const result = score.data
  const unreliable = result !== undefined && result.coveragePercent < minCoveragePercent
  const stretches = result?.issues?.filter((issue) => !isWholeRecording(issue)) ?? []
  return (
    <Flex vertical gap={spacing.xs} className={result ? 'hm-review-panel__autoscore has-result' : 'hm-review-panel__autoscore'}>
      <Flex align="center" justify="space-between" gap={spacing.sm} wrap>
        <Typography.Text strong>Đánh giá tự động (tham khảo)</Typography.Text>
        <Button size="small" loading={score.isPending} onClick={() => score.mutate(submissionId)}>
          {result ? 'Đánh giá lại' : 'Đánh giá tự động'}
        </Button>
      </Flex>
      {unreliable && (
        <Typography.Text style={{ color: colors.textMuted }}>
          {`Điểm tham khảo: ${result.score}/100${scoreParts(result)}`}
        </Typography.Text>
      )}
      {result && !unreliable && (
        <Typography.Text>
          <Typography.Text strong style={{ fontSize: typography.cardHeading.fontSize }}>
            <CountUp value={result.score} suffix="/100" />
          </Typography.Text>
          {scoreParts(result)}
        </Typography.Text>
      )}
      {result && scoreWarnings(result).map((text) => <Alert key={text} type="warning" showIcon title={text} />)}
      {stretches.length > 0 && (
        <ul aria-label="Đoạn lệch so với bản mẫu" style={{ margin: 0, paddingInlineStart: spacing.lg }}>
          {stretches.map((issue) => (
            <li key={`${issue.startSeconds}-${issue.kind}`}>{issueText(issue)}</li>
          ))}
        </ul>
      )}
      {result?.aiComment && (
        <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-line' }}>
          <Typography.Text strong>Nhận xét của AI:</Typography.Text> {result.aiComment}
        </Typography.Paragraph>
      )}
      {result && !result.aiComment && (
        <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>{missingComment(result.aiCommentError)}</Typography.Text>
      )}
      {score.isError && (
        <Typography.Text type="danger">{practiceErrorMessage(score.error, 'Không đánh giá tự động được. Vui lòng thử lại.')}</Typography.Text>
      )}
      {!result && !score.isError && (
        <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>
          So với bản mẫu của bài tập: giọng hát tính 70% cao độ, 30% nhịp; nhạc cụ tính 60% hợp âm, 40% nhịp; rồi nhân với phần bài đã hát hoặc chơi. Chỉ để tham khảo, không lưu và không thay kết quả nhận xét.
        </Typography.Text>
      )}
    </Flex>
  )
}

/**
 * Listen to a submission and review it manually (FE-42–FE-44, LI-03, LI-05), beside the queue (artifact PracticeReviewPage). The first review sets "Đạt" or "Cần
 * chỉnh sửa", a comment required for the latter (POST …/feedback); later comments may change the result on the
 * member's newest attempt (POST …/comments). Earlier reviews stay as history.
 */
export function ReviewPanel({ submissionId, initialResult, initialComment, onDone }: Readonly<ReviewPanelProps>) {
  const { message } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  // A comment typed and not sent yet: leaving the page asks first (form-input audit #14).
  const typedComment: string | undefined = Form.useWatch('comment', form)
  // The decision just saved, shown in place for a moment before the next submission is picked.
  const [decided, setDecided] = useState<string>()
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const submission = useSubmission(submissionId)
  const review = useReviewSubmission()
  const comment = useCommentSubmission()
  const data = submission.data
  const reviewed = Boolean(data?.feedbacks.length)
  const saving = review.isPending || comment.isPending

  useEffect(() => () => clearTimeout(advanceTimer.current), [])

  const handleFinish = ({ result, comment: text }: FormValues) => {
    if (!data || saving) return
    const callbacks = {
      onSuccess: () => {
        message.success(reviewed ? 'Đã thêm nhận xét.' : 'Đã lưu nhận xét.')
        const outcome: ReviewResult = result === 'needsRevision' ? 'needsRevision' : 'passed'
        if (reviewed) {
          form.setFieldValue('comment', '')
        } else {
          setDecided(`Đã nhận xét: ${practiceStatusLabels[outcome]}`)
          clearTimeout(advanceTimer.current)
          advanceTimer.current = setTimeout(onDone, 700)
        }
      },
      onError: (error: Error) => message.error(practiceErrorMessage(error, 'Không thể lưu nhận xét. Vui lòng thử lại.')),
    }
    // "Đạt" chosen after starting from a row would otherwise send the bare mark as the comment.
    const trimmed = commentWords(text) ? text?.trim() : undefined
    if (reviewed) {
      comment.mutate({ id: data.id, comment: trimmed ?? '', result: result === 'keep' ? undefined : result }, callbacks)
    } else if (result && result !== 'keep') {
      review.mutate({ id: data.id, result, comment: trimmed }, callbacks)
    }
  }

  /** The first review: the button is the result; "Cần chỉnh sửa" asks for a comment first (the form's rule). */
  const decide = (result: ReviewResult) => {
    form.setFieldValue('result', result)
    form.submit()
  }

  if (!submissionId) {
    return (
      <aside className="hm-review-panel" aria-label="Nghe và nhận xét">
        <Typography.Text style={{ color: colors.textMuted }}>Chọn một bản thu trong danh sách để nghe và nhận xét.</Typography.Text>
      </aside>
    )
  }

  return (
    <aside className="hm-review-panel" aria-label={data ? `Nghe và nhận xét bản thu của ${data.memberName}` : 'Nghe và nhận xét'}>
      {submission.isPending && <SectionSkeleton rows={4} label="Đang tải bản thu" />}
      {submission.isError && (
        <ErrorState title="Không thể tải bản thu" error={submission.error} hasData={submission.data !== undefined} onRetry={() => submission.refetch()} retrying={submission.isFetching} />
      )}
      {data && (
        // Three zones: the header and the decision footer stay put, the body between them scrolls (G4: the two
        // decision buttons stay in view at 1366×768 however long the review history is).
        <Form<FormValues>
          form={form}
          layout="vertical"
          initialValues={{ result: initialResult, comment: initialComment }}
          onFinish={handleFinish}
          className="hm-review-panel__form"
        >
          <LeaveGuard when={!decided && Boolean(commentWords(typedComment)) && typedComment !== initialComment} title="Rời khỏi trang nhận xét?">
            Nhận xét chưa gửi sẽ mất.
          </LeaveGuard>
          <div className="hm-review-panel__head">
            <h2 className="hm-review-panel__name">{data.memberName}</h2>
            <Typography.Paragraph style={{ color: colors.textMuted, margin: 0 }}>
              {data.assignmentTitle} · lần {data.attemptNo}, gửi lúc {formatDateTime(data.submittedAt)} ·{' '}
              {formatDuration(data.durationSeconds)}
            </Typography.Paragraph>
          </div>
          <Flex vertical gap={spacing.md} className="hm-review-panel__body">
            <div className="hm-review-panel__audio">
              {/* A sung recording has no transcript; the empty captions track only marks that none exists. */}
              <audio controls src={data.audioUrl} style={{ width: '100%' }} aria-label={`Bản thu của ${data.memberName}`}>
                <track kind="captions" />
              </audio>
            </div>
            <AutoScore submissionId={data.id} />
            {data.feedbacks.length > 0 && (
              <div>
                <p className="hm-rubric">Nhận xét trước đó</p>
                <ul className="hm-review-panel__feedbacks">
                  {data.feedbacks.map((feedback) => (
                    <li key={feedback.id}>
                      <Typography.Text style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
                        {formatDateTime(feedback.reviewedAt)} · {practiceStatusLabels[feedback.result]}
                        {feedback.reviewerName && ` · ${feedback.reviewerName}`}
                      </Typography.Text>
                      {feedback.comment && <div>{feedback.comment}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {reviewed ? (
              <Form.Item label="Đổi kết quả" name="result">
                <Radio.Group optionType="button" buttonStyle="solid" options={[{ value: 'keep', label: 'Giữ nguyên' }, ...resultOptions]} />
              </Form.Item>
            ) : (
              // The result is set by the button pressed below.
              <Form.Item name="result" hidden rules={[{ required: true, message: 'Vui lòng chọn kết quả.' }]}>
                <Input />
              </Form.Item>
            )}
            <Form.Item
              style={{ marginBottom: 0 }}
              label="Nhận xét"
              name="comment"
              dependencies={['result']}
              rules={[
                { max: 1000, message: 'Nhận xét tối đa 1000 ký tự.' },
                ({ getFieldValue }) => ({
                  validator: (_, value?: string) => {
                    if (commentWords(value) || (!reviewed && getFieldValue('result') !== 'needsRevision')) return Promise.resolve()
                    const required = reviewed ? 'Vui lòng nhập nhận xét.' : 'Vui lòng nhập nhận xét khi cần tập thêm.'
                    return Promise.reject(new Error(required))
                  },
                }),
              ]}
            >
              <Input.TextArea rows={3} showCount maxLength={1000} placeholder="Nhận xét và hướng dẫn cho ca viên" />
            </Form.Item>
          </Flex>
          <div className="hm-review-panel__foot">
            {decided && <output className="hm-review-panel__done hm-pop">{decided}</output>}
            {!decided && reviewed && (
              <Button type="primary" htmlType="submit" loading={saving}>
                Gửi nhận xét
              </Button>
            )}
            {!decided && !reviewed && (
              <Flex gap={spacing.sm} justify="flex-end">
                <Button onClick={() => decide('needsRevision')} loading={saving && review.variables?.result === 'needsRevision'} disabled={saving}>
                  {practiceStatusLabels.needsRevision}
                </Button>
                <Button type="primary" onClick={() => decide('passed')} loading={saving && review.variables?.result === 'passed'} disabled={saving}>
                  {practiceStatusLabels.passed}
                </Button>
              </Flex>
            )}
          </div>
        </Form>
      )}
    </aside>
  )
}
