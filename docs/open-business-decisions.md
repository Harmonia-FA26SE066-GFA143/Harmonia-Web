# Business Decisions Register

Cleaned 2026-10-20. The earlier "Report 1 Business Rule Audit" (a 49-row change table, the long UNRESOLVED list, self-registration and "Stitch behavior not adopted" sections) was removed: it recorded how rules changed before the BE existed and most of its questions are now answered by the BE.

## Authority

1. The BE code (controllers, DTOs, validators, enums, `ErrorCodes.cs`) decides every behavior it covers (owner decision 2026-10-07).
2. Where the BE has no endpoint or rule, the capability stays `TBD: Backend API missing` in `docs/tbd-backlog.md`, and the owner decisions below describe the intended behavior.
3. Requirements source: the official [Report 1 – Project Introduction](https://docs.google.com/document/d/1AWlef2YGpVZlhaPrV9ga_QsX3DdT8XTLVe2BKkMStpM/edit). FE, LI and EX references point to its functional requirements, limitations and exclusions.

Labels used in `docs/business/`: **EXPLICIT** (Report 1), **INTERPRETATION** (a reasonable modeling reading), **BE contract** (verified in the BE with `path:line`), **Owner decisions still standing** (BE silent).

## Where the owner's earlier decisions lost to the BE

| Earlier decision | What the BE does |
|---|---|
| Self-registration with pending/rejected **accounts** | The BE now accepts an anonymous **join request**, not an account: `POST api/member-registrations`; the Admin accepts it to create a Choir Member account, or deletes it. Account creation still emails the first password (`roles-permissions.md`, BE `c7b514d`). |
| Google sign-in not adopted | `POST /api/auth/google` exists for pre-created accounts. |
| Programs per week or per day, "Draft → Confirmed → Cancelled", 7-step preparation, recurring events | Individual events, `Draft` / `Published` / `Cancelled`, no series or readiness states (`liturgical-program.md`). |
| Per-song review with aggregation, rejection-reason catalog, Suspended / Superseded / Finalized | One decision for the whole list; five list states with versions (`song-approval.md`). |
| Attendance values Present / Absent only | `Present`, `Absent`, `Late`, `Excused` (`rehearsal-attendance.md`). |
| A member may change a participation answer until a lock date | One answer per invitation (`rehearsal-attendance.md`). |
| "Finalize Program" with a required reason when short | Roster finalization needs an approved song list, no reason (`roster.md`). |

## Owner answers still in force (Daniel, 2026-09-30 and 2026-10-01)

Stored in the business files (`roles-permissions.md`, `choir-skills.md`, `liturgical-program.md`, `song-approval.md`, `rehearsal-attendance.md`, `practice-submission.md`, `roster.md`). Items kept elsewhere:

- **Reports**: export is a downloadable PDF; metric definitions for attendance rate, overdue and confirmation rate are in the business files. The BE also offers CSV, XLSX, XML and JSON (`ReportFormat.cs`).
- **Activity history**: record important actions only; keep entries for 5 years. Which actions beyond the six FE-54 kinds count as important is to be clarified.
- **Still open**: notification channels beyond what the BE sends (C5), material size limits. Choir Director reports were decided on 2026-10-25: the Web uses the BE per-member reports (Web #199, tbd-backlog B24). General Settings content is the BE's (`SystemSettingKeys`, labels and groups from the BE since `718696c`).

## Owner decisions 2026-10-26

- **Choirs (D8)**: a separate Choirs page for the Admin (`/admin/choirs`: create, edit, set the director, members); the Choir Director's page shows only their choirs, read only for the choir itself (Web #205).
- **Liturgical names**: use the BE translations and give the Admin a translation tab on the liturgical catalog page; the Web's own name list is removed (Web #207, tbd-backlog B25).
- **Trend charts**: attendance and practice by period for the Choir Director and the Admin, from `GET /api/reports/activity-trend` (Web #209).
- **Delivery**: fewer, larger Web PRs per BE update.

## Owner decisions 2026-10-27

- **Song classification and three-tier roster** (BE `d1ca63e`): the Web follows the BE, delivered in three PRs (Web #223 Admin and library, #225 song suggestions, #227 roster tiers). The BE answered the Web's questions on 2026-10-26 (extra people per song, replacing after early finalization, earlier data kept, theme tree rules, suggestion ranking).

- **Suggestion ranking** (decided 2026-10-27): keep the BE's order, never-sung songs first at equal score (`SongSuggestionService.cs:53`). The Web shows how often and when each song was sung, so the director weighs a familiar song against a fresh one.
- **Vocal parts at the whole-service level** (decided 2026-10-27): keep them. The BE pre-fills song requirements without the vocal parts but accepts any skill as a whole-service requirement; the Web offers the vocal parts there, which covers Report 1 FE-35 / FE-37 (singers per vocal part, warnings for missing vocal skills). Superseded: since BE `886a94d` voice parts are staffed per song only (owner decision of 2026-12-11 below).
- **Overlapping events** (decided 2026-10-27): the BE should refuse to assign a member to two events at overlapping times; requested as tbd-backlog B40.

## Owner decisions 2026-11-07

- **One Web PR for the BE update** (BE `d550665`): events need a serving choir and a lead choir, a reason when a choir leaves a published event, the substitute director, "confirm all" invitations and the automatic score of a submission are delivered together (Web `504a506`, `b906d14`, `2c6ed1f`). The interactive MusicXML score is separate Web work.
- **Substitute director candidates** (decided 2026-11-07): the Web offers only Choir Directors who already direct a choir, other than the choir's own director, until the BE lets the Parish Priest list directors (tbd-backlog B48).
- **Attendance start check** (decided 2026-11-07): the Web does not read `Rehearsal.AttendanceStartCheckEnabled`; the attendance sheet stays read-only before the start time and relies on `REHEARSAL_NOT_STARTED` (tbd-backlog B49).

## BE decisions 2026-11-10

- **Substitute director candidates:** B48 is superseded by the existing `GET api/director-notes/recipients`, which returns every active Choir Director to the Parish Priest. The substitute picker may reuse that API; it no longer needs to restrict candidates to directors attached to a choir.
- **Timed lyrics:** B42 is implemented per audio material, against one Lyrics material of the same song. The Choir Director writes whole line-level timing; every signed-in role reads it.
- **Join requests and director succession:** the BE contract now defines anonymous member registration and the nomination → review → training/waiver → Admin appointment workflow. These are implemented contracts, not open owner decisions.
## Confirmed BA decisions — Daniel, 2026-10-01

The owner's "Confirmed Business Decisions" of 2026-10-01 (kept locally, not published) is the owner-supplied record of intent for the event lifecycle, music program versioning, readiness and emergency handling. It carries a BE-override note at the top; follow the BE where they differ.

## Owner decisions 2026-12-03

- Finalizing a roster sends the assignment notices in the same step ("Chốt phân công" = finalize, then `POST /api/service-rosters/{id}/notifications` with `memberIds: []`). The manual "Gửi thông báo phân công" stays for re-sending. The BE could do this inside `FinalizeAsync` instead; until then the Web makes the second call.

- A rehearsal linked to a program must end no later than the Mass begins ("Bắt buộc, chặn lại"). Enforced by the BE since `5c02ca9` (`REHEARSAL_AFTER_EVENT`, tbd-backlog B72) and checked in the Web form before saving.

## Owner decisions 2026-12-04

- **Confirm all after the Mass:** keep "Xác nhận hộ" on past events, for demos; the BE allows it on purpose (`EventParticipationService.cs:158-159`). The Web warns that it is meant for test runs once the Mass is past.
- **Times:** `DateTime` values are shown on the user's own clock; an event's date and time are parish wall clock (UTC+7) and are read as `+07:00` before any comparison (see `api-conventions.md`, "Ids and dates").
- **Overnight rehearsals:** not needed. A rehearsal is entered as one day with a start and an end time; nothing is asked of the BE.
- **Report export scope:** the export takes exactly the filters on the report page (month, season and choir; month and season may be combined, and both may be empty), as the BE allows (`ExportReportRequestValidator.cs:13-16`). The Web no longer asks for "month or season" (Web #349).
- **New liturgical slot from the song-list proposal:** kept as it is. A Choir Director may type a new slot name in the slot picker and it is created at once for the whole parish (`POST api/lookups/liturgical-slots`, Admin and Choir Director, `LookupsController.cs:128-129`); no extra confirmation.

## Use of this register

When implementation depends on something neither the BE nor an owner decision settles, record the dependency and ask the owner. Do not turn an interpretation into a requirement or fill gaps with general Catholic liturgical assumptions, UI conventions or guessed API behavior.

## Owner decisions 2026-12-11

- **Roster fill order:** instruments first, then the low voices Nam trầm and Nữ trầm (Bass, Alto) in one tier, then the high voices Nam cao and Nữ cao (Tenor, Soprano), and last Đơn ca, Đáp ca and Hỗ trợ điều phối. Requested as tbd-backlog B85.
- **Voice parts per song:** a song's mandatory voice parts are staffed per song and finalized with the songs; whole-service finalization stays for the instruments only. A member who plays an instrument may also sing a voice part. Requested as B84.
- **Rotation:** members rotate between the songs of one event and between events, voice parts included (B86; the per-skill rotation between events is done at BE `43899d5`).
- **Approval screens:** the Choir Director's join requests are grouped by choir, with accept-all and decline-all per choir (B87, done at BE `822b0d7`); pending skills are grouped by member, with approve-all per member through `bulk-approve`.

## Owner decisions 2026-12-13

- **Members offered for a roster line** are ranked by the Web (`business/roster.md`).
- **Automatic practice score:** a warning when the recording matches too little of the reference; the fixes to the score itself are asked of the BE (B89 to B95).
- **Rehearsal clash:** the form warns while the time is being picked; the BE still decides (B96, B97).

## Owner decisions 2026-12-17

- **No new requests to the BE:** the BE now only fixes the features that exist; `tbd-backlog.md` takes no new row.
- **Roster, voice parts with a gender:** only members of that gender are offered; members without a gender are not listed.
- **Roster, whole-service members on songs:** a member staffed for the whole service is named on each song needing that skill, counted there, and changed in the whole-service part only.
- Superseded by BE `075a8e0`: "Voice parts per song" of 2026-12-11; voice parts and instruments now go in both tiers (`business/roster.md`).
