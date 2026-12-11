import { Button, Typography } from 'antd'
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '@/app/router/paths'
import naveAisle from '@/assets/images/brand/parish-nave-aisle.webp'
import sanctuaryAltar from '@/assets/images/brand/parish-sanctuary-altar.webp'
import { useContactEmail } from '@/features/settings'
import { ScrollReveal, StaffGlowDivider, StaggerGroup, useScrollParallax } from '@/shared/motion'
import { BrandMark, HeroNave, Icon, StatusTag, visuallyHidden, type StatusTagProps } from '@/shared/ui'
import { colors, gold, media, seasonColors, spacing, spine, typography } from '@/styles/tokens'
import { LandingStory } from './LandingStory'
import './landing-motion.css'

const roles = [
  { title: 'Cha xứ', where: 'Trên web', text: 'Lên lịch phụng vụ, duyệt danh sách bài hát và theo dõi việc chuẩn bị cho các Thánh lễ quan trọng.' },
  { title: 'Ca trưởng', where: 'Trên web', text: 'Quản lý ca viên và kho bài hát, lập lịch tập, phân công, giao bài và điểm danh.' },
  { title: 'Ca viên, nhạc công', where: 'Trên ứng dụng di động', text: 'Xác nhận tham gia, xem bài đã duyệt, gửi bản thu luyện tập và đọc nhận xét.' },
  { title: 'Quản trị viên', where: 'Trên web', text: 'Cấp tài khoản, cấu hình danh mục phụng vụ và xuất báo cáo.' },
]

type Mark = { label: string } & Pick<StatusTagProps, 'color' | 'mark'>

/**
 * Illustration only (labelled "Minh hoạ" on the page): the Sundays of Advent 2026 with made-up preparation states, to
 * show what a Director sees. Not data from the backend; the public page has none.
 */
const advent: { day: string; month: string; celebration: string; marks: Mark[] }[] = [
  { day: '29', month: 'tháng 11', celebration: 'Chúa Nhật I Mùa Vọng', marks: [{ label: 'Đã duyệt danh sách', color: 'green' }, { label: 'Đủ phân công', color: 'green' }] },
  { day: '06', month: 'tháng 12', celebration: 'Chúa Nhật II Mùa Vọng', marks: [{ label: 'Đã duyệt danh sách', color: 'green' }, { label: 'Thiếu 2 giọng trầm', color: 'gold' }] },
  { day: '13', month: 'tháng 12', celebration: 'Chúa Nhật III Mùa Vọng', marks: [{ label: 'Chờ Cha xứ duyệt', color: 'gold' }] },
  { day: '20', month: 'tháng 12', celebration: 'Chúa Nhật IV Mùa Vọng', marks: [{ label: 'Chưa lập danh sách', mark: 'draft' }] },
]

const serif: CSSProperties = { fontFamily: typography.displayFontFamily, fontWeight: 600, fontVariantNumeric: 'lining-nums', margin: 0 }
// The page runs edge to edge; its content keeps the shell's measure.
const measure: CSSProperties = { boxSizing: 'border-box', maxWidth: 1440, marginInline: 'auto', paddingInline: 40 }
const goldRule = `1px solid ${gold.line}`
// The ivory band fills the rest of the first screen under the hero.
const bandHeight = 260

/** Public landing page (redesigned 2026-11-03 as a week of the liturgical calendar), rendered outside the application shell. */
export function LandingPage() {
  const navigate = useNavigate()
  // Set by the Admin (Contact.Email, readable before signing in); the project address until then.
  const contactEmail = useContactEmail()
  const aperture = useRef<HTMLCanvasElement>(null)
  const [modelUnavailable, setModelUnavailable] = useState(false)
  const showPhoto = useCallback(() => setModelUnavailable(true), [])
  const heroNameParallax = useScrollParallax<HTMLSpanElement>(0.08, 24)
  const sanctuaryPlateParallax = useScrollParallax<HTMLDivElement>(0.06, 16)
  const closeNaveParallax = useScrollParallax<HTMLDivElement>(0.08, 24)

  // A real link (open in a new tab, visible URL); a plain click still navigates inside the app.
  const goTo = (path: string, viewTransition = false) => (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(path, { viewTransition })
  }
  // Signing in opens the hero's window: the sign-in page holds the same window and name (AuthCard), and the browser
  // morphs one into the other where it supports view transitions.
  const goToSignIn = goTo(paths.login, true)
  // From the close, its own window is the one that opens (global.css, html[data-door]).
  const goToSignInFromClose = (event: MouseEvent) => {
    document.documentElement.dataset.door = 'close'
    goToSignIn(event)
  }
  // Back on this page, the hero window is the door again.
  useLayoutEffect(() => {
    delete document.documentElement.dataset.door
  }, [])
  const large = { paddingInline: spacing.xl, height: 52, fontSize: 16, fontWeight: 600 }

  return (
    <main style={{ background: colors.background }}>
      {/*
        Hero: the name set very large behind a window of light, which covers the foot of its middle letters. The drawn
        nave and its scrim lie under both. The name is decoration here: the header and the heading say it to readers.
      */}
      <section aria-labelledby="hero-heading" className="landing-hero">
        <HeroNave aperture={aperture} onUnavailable={showPhoto} />
        <div aria-hidden style={{ position: 'absolute', inset: 0, background: media.heroScrim }} />
        <div aria-hidden className="landing-hero__sanctuary-aura" />
        <div aria-hidden className="landing-hero__motes">
          <span className="landing-hero__mote landing-hero__mote--1" />
          <span className="landing-hero__mote landing-hero__mote--2" />
          <span className="landing-hero__mote landing-hero__mote--3" />
          <span className="landing-hero__mote landing-hero__mote--4" />
        </div>
        <header className="landing-hero__header" style={{ ...measure, position: 'relative', zIndex: 3, width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBlock: spacing.lg }}>
          <span className="hm-brand" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm + 2, color: media.text, fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em' }}>
            <BrandMark size={36} />
            {/* The name is already written across the hero. */}
            <span style={visuallyHidden}>Harmonia</span>
          </span>
          <Button ghost href={paths.login} onClick={goToSignIn} style={{ paddingInline: spacing.lg, height: 40, fontWeight: 600 }}>
            Đăng nhập
          </Button>
        </header>
        <div aria-hidden className="landing-hero__name">
          <span ref={heroNameParallax} className="landing-hero__name-depth">
            Harmonia
          </span>
        </div>
        <div className="landing-hero__stage">
          <Typography.Paragraph className="landing-hero__lead landing-hero__lead-reveal" style={{ margin: 0, color: media.textMuted, fontSize: 16, lineHeight: 1.6 }}>
            Cha xứ duyệt danh sách bài hát, Ca trưởng lập lịch tập và phân công, Ca viên luyện tập trên điện thoại. Harmonia kết nối mọi
            bước trên cùng một lịch phụng vụ.
          </Typography.Paragraph>
          <div className="landing-hero__window">
            {modelUnavailable ? (
              <img src="/media/church-light-poster.webp" alt="" aria-hidden className="landing-hero__light" />
            ) : (
              <canvas ref={aperture} className="landing-hero__light" />
            )}
            <div aria-hidden style={{ position: 'absolute', inset: 0, background: media.windowScrim }} />
            <StaffGlowDivider tone="gold" className="landing-hero__divider" />
            <Typography.Title id="hero-heading" level={1} className="landing-hero__window-heading" style={{ ...serif, position: 'relative', color: media.text, fontSize: 34, lineHeight: 1.24, letterSpacing: '-0.02em', textAlign: 'center', textWrap: 'balance' }}>
              Mỗi Thánh lễ, <br />
              một ca đoàn sẵn sàng.
            </Typography.Title>
            {/* On the dark scrim the sign-in is a white button. */}
            <Button className="landing-hero-sign-in landing-hero__window-cta" href={paths.login} onClick={goToSignIn} style={{ ...large, position: 'relative', marginTop: spacing.lg }}>
              Đăng nhập
            </Button>
          </div>
          <StaggerGroup as="div" className="landing-hero__contact" staggerMs={75} delayMs={220}>
            {/* A request to join, not an account: an Admin decides and the server then emails the sign-in. */}
            <Button ghost href={paths.join} onClick={goTo(paths.join)} style={{ height: 44, fontWeight: 500 }}>
              Đăng ký tham gia ca đoàn
            </Button>
            <Button ghost icon={<Icon name="mail" />} href={`mailto:${contactEmail}`} style={{ height: 44, fontWeight: 500 }}>
              Liên hệ Quản trị viên
            </Button>
          </StaggerGroup>
        </div>
      </section>

      {/* The season band: the one place on this page where season colour and the ribbon appear. */}
      <section aria-labelledby="season-heading" style={{ background: colors.ivory, borderBottom: `1px solid ${colors.border}` }}>
        <div className="landing-season-grid" style={{ ...measure, minHeight: bandHeight - 1 }}>
          <ScrollReveal as="div" variant="rise" className="landing-season-intro" style={{ padding: `${spacing.xxl + spacing.lg}px ${spacing.lg}px ${spacing.lg}px 0` }}>
            <span
              aria-hidden
              className="hm-unroll landing-season-ribbon"
              style={{ position: 'absolute', top: 0, left: 0, width: 18, height: 60, background: seasonColors.purple.cloth, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }}
            />
            <h2 id="season-heading" style={{ ...serif, fontSize: 36, lineHeight: 1.24, color: seasonColors.purple.ink }}>
              Mùa Vọng
            </h2>
            <Typography.Text style={{ display: 'block', marginTop: spacing.xs, fontSize: 13, color: colors.textMuted }}>
              Bốn Chúa Nhật chuẩn bị mừng Chúa Giáng Sinh
            </Typography.Text>
            <Typography.Text style={{ display: 'block', marginTop: spacing.md, fontSize: 12, fontWeight: 500, color: gold.ink }}>
              Lịch minh hoạ cho quy trình chuẩn bị phụng vụ
            </Typography.Text>
          </ScrollReveal>
          <StaggerGroup as="ol" staggerMs={70} delayMs={60} style={{ display: 'contents', listStyle: 'none' }}>
            {advent.map((sunday) => (
              <li key={sunday.day} className="landing-season-grid__day">
                <p style={{ margin: 0, display: 'flex', alignItems: 'baseline', gap: spacing.sm, color: colors.primary }}>
                  <span className="landing-season-day__numeral" style={{ fontSize: 42, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.03em' }}>{sunday.day}</span>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{sunday.month}</span>
                </p>
                <p style={{ ...serif, margin: `${spacing.sm + 2}px 0 ${spacing.md}px`, fontSize: 25, lineHeight: 1.26, color: colors.textPrimary, textWrap: 'balance' }}>{/* Keep "Chúa Nhật I" together so the title breaks before the season. */}
                  {sunday.celebration.replace(/(Nhật) /, '$1 ')}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
                  {sunday.marks.map(({ label, ...mark }) => (
                    <StatusTag key={label} {...mark} style={{ marginInlineEnd: 0 }}>
                      {label}
                    </StatusTag>
                  ))}
                </div>
              </li>
            ))}
          </StaggerGroup>
        </div>
      </section>

      <LandingStory />

      {/* The close: the roles and the way in, on the songbook's bookcloth. */}
      <section aria-labelledby="roles-heading" style={{ background: spine.background, color: spine.text }}>
        <div style={{ ...measure, paddingBlock: `${spacing.xxl * 2}px ${spacing.xxl * 1.5}px` }}>
          <div className="landing-roles-head">
            <ScrollReveal variant="rise">
              <Typography.Title id="roles-heading" level={2} style={{ ...serif, fontSize: 46, lineHeight: 1.18, letterSpacing: '-0.02em', color: media.text, maxWidth: 580 }}>
                Mỗi người một việc, chung một lịch.
              </Typography.Title>
              <Typography.Paragraph style={{ margin: `${spacing.md}px 0 0`, fontSize: 17, lineHeight: 1.65, color: spine.text, maxWidth: '48ch' }}>
                Quyền được chia theo đúng trách nhiệm trong cộng đoàn — từ cung thánh đến từng buổi tập hát của giáo xứ.
              </Typography.Paragraph>
            </ScrollReveal>
            <ScrollReveal variant="fade-scale" className="landing-parish-plate">
              <figure style={{ margin: 0 }}>
                <div className="landing-parish-plate__frame">
                  <div ref={sanctuaryPlateParallax} className="landing-parish-plate__parallax">
                    <img src={sanctuaryAltar} alt="Gian cung thánh trong nhà thờ giáo xứ" decoding="async" />
                  </div>
                </div>
                <figcaption>Gian cung thánh · Giáo xứ Tân Định</figcaption>
              </figure>
            </ScrollReveal>
          </div>
          <StaggerGroup as="div" className="landing-roles-grid" staggerMs={70} style={{ marginTop: spacing.xxl, borderTop: goldRule }}>
            {roles.map((role) => (
              <article key={role.title} className="landing-role-card">
                <Typography.Title level={3} style={{ ...serif, fontSize: 26, lineHeight: 1.24, letterSpacing: '-0.015em', color: media.text }}>
                  {role.title}
                </Typography.Title>
                <Typography.Text style={{ display: 'block', marginTop: spacing.xs, fontSize: 12, fontWeight: 500, color: spine.groupTitle }}>{role.where}</Typography.Text>
                <Typography.Paragraph style={{ margin: `${spacing.md}px 0 0`, fontSize: 15, lineHeight: 1.65, color: spine.text }}>{role.text}</Typography.Paragraph>
              </article>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/*
        The close answers the opening: the real parish nave along the center aisle under the same arched window, now holding
        the ways in. Its "Đăng nhập" opens this window into the sign-in form, as the hero's does.
      */}
      <section aria-labelledby="contact-heading" className="landing-close">
        <div aria-hidden className="landing-close__nave">
          <div ref={closeNaveParallax} className="landing-close__photo-wrap">
            <img src={naveAisle} alt="" decoding="async" className="landing-close__photo" />
          </div>
          <div style={{ position: 'absolute', inset: 0, background: media.heroScrim }} />
        </div>
        <div className="landing-close__window">
          <ScrollReveal variant="rise" className="landing-close__portal-content">
            <StaffGlowDivider tone="gold" className="landing-close__divider" />
            <Typography.Title id="contact-heading" level={2} className="landing-close__title">
              Cần tài khoản cho giáo xứ?
            </Typography.Title>
            <Typography.Paragraph className="landing-close__lead">
              Quản trị viên giáo xứ cấp tài khoản và phân vai trò cho từng thành viên phục vụ. Nếu đã có tài khoản, xin mời đăng nhập để tiếp tục.
            </Typography.Paragraph>
            <Button className="landing-hero-sign-in" href={paths.login} onClick={goToSignInFromClose} style={large}>
              Đăng nhập
            </Button>
            <Button ghost href={paths.join} onClick={goTo(paths.join)} style={{ height: 44, fontWeight: 500, marginTop: spacing.sm }}>
              Đăng ký tham gia ca đoàn
            </Button>
            <a href={`mailto:${contactEmail}`} className="on-media-link landing-close__mail">
              <Icon name="mail" /> {contactEmail}
            </a>
          </ScrollReveal>
        </div>
        <footer className="landing-close__foot">
          <span className="landing-close__brand">
            <BrandMark size={24} />
            <span style={{ minWidth: 0, textWrap: 'balance' }}>Harmonia · Hệ thống điều phối ca đoàn và quản lý âm nhạc phụng vụ</span>
          </span>
          <span>Giáo xứ Tân Định</span>
        </footer>
      </section>
    </main>
  )
}
