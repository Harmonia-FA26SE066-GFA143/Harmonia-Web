# Harmonia Web — UX Writing & Domain Language Guidelines

**Status:** working source of truth for user-facing Vietnamese copy  
**Baseline:** Harmonia-Web `main@21eda39`  
**Backend checked:** Harmonia-BE `main@5c02ca9` (read-only)  
**Mobile checked:** Harmonia-Mobile `feat/mobile-stitch-ui@b10e83f` (read-only)  
**Last audit:** 2026-12-10

This document governs words shown to users in Harmonia-Web. It does not rename TypeScript identifiers, API fields, routes, backend enum values, database fields or business rules.

## 1. Scope and evidence

The audit covers:

- JSX/TSX text, labels, placeholders, helper text and accessibility labels.
- Shared loading, empty, error, offline and permission states.
- Dialogs, confirmations, toast messages and notifications.
- Feature error maps and backend error fallbacks.
- Status labels, filters, navigation and report headings.

Business meaning follows this order: owner instruction, the verified backend contract, the committed business documents, then existing UI patterns. The backend is authoritative for states, permissions and consequences. The Mobile app is a terminology cross-check for the Choir Member experience, not a source for Web architecture.

## 2. Voice and sentence rules

- Write in Vietnamese, sentence case, with a warm and direct tone.
- Name the user's task and its result. Avoid implementation terms such as payload, entity, resource, configuration, sync, request failed or operation.
- Prefer an action that tells the user what to do: “Vui lòng kiểm tra lại thông tin.”, “Thử lại”, “Chọn ca đoàn khác”.
- Errors explain the situation and recovery. Never expose raw exception text, stack traces, backend messages or status codes as the only explanation.
- Empty states say what is missing and, when possible, offer the next useful action.
- Loading states say what is being loaded, not “processing” or “fetching”.
- Confirmation dialogs name the consequence of the action. Destructive actions remain explicit and reversible only when the backend supports reversal.
- Keep technical identifiers in code and diagnostics; do not translate them into user-facing copy.

## 3. Canonical terminology

| Concept / backend meaning | Canonical UI term | Avoid in user-facing copy | Notes |
| --- | --- | --- | --- |
| `ParishPriest` | Cha xứ | Priest, linh mục, người duyệt | The Web role name used by the product. |
| `ChoirDirector` | Ca trưởng | Director, quản lý, trưởng nhóm | |
| `ChoirMember` | Ca viên | Thành viên, member | “Thành viên” is acceptable only when referring to a generic group outside choir membership. |
| `Admin` | Quản trị viên | Admin, quản trị hệ thống khi chỉ người | “Quản trị hệ thống” is a workspace label; “Quản trị viên” is a person. |
| `LiturgicalEvent` | Lễ; Thánh lễ when it is a Mass; menu and page title: Lịch lễ | Chương trình, chương trình phụng vụ, sự kiện, buổi lễ, event | Owner 2026-12-10. A rite without a Mass type (Hôn phối, An táng…) is named by its rite; “nghi thức” when a general word is needed. “Chương trình” is not reused for the song list. Backend notifications still say “sự kiện” (requested from the BE). |
| `SongList` | Danh sách bài hát | Song list, danh sách nhạc | |
| `Rehearsal` | Buổi tập | Session, rehearsal | |
| Participation request / response | Xác nhận tham gia; yêu cầu xác nhận tham gia | Request, participation request | Use “phục vụ” only when the sentence needs to explain the liturgical context. |
| Participation answer | Sẽ tham gia / Báo vắng / Chưa chắc / Chưa phản hồi | Xác nhận, Từ chối, Không tham gia, Chưa chắc chắn | Owner 2026-12-10. “Báo vắng” keeps the answer before the Mass apart from attendance (Vắng có phép / Vắng không phép). |
| `ServiceRoster` | Phân công | Roster, staffing | Use “phân công phục vụ” when the target is not obvious. |
| Personnel requirement | Số người cần; per song: Người cần cho bài này; no shortage: Không thiếu người | Yêu cầu nhân sự, nhân sự, vai; “Đã đủ người” on a part, since the BE reports shortages only and a part may need nobody | Owner 2026-12-10. The whole-Mass scope is always “Cả Thánh lễ”, never “cả buổi lễ”. |
| Practice assignment | Bài tập; Giao bài tập / Gỡ bài tập | Assignment, task, thu hồi bài tập | Owner 2026-12-10 kept “Bài tập”. |
| Practice review | Chờ nghe; Nghe và nhận xét (row button: Nghe & góp ý); Đạt yêu cầu; Cần tập thêm; Quá hạn gửi | Chấm, chấm bài, chờ chấm, Đạt, Cần chỉnh sửa | Owner 2026-12-10. Automatic pitch scoring is “Đánh giá tự động”. Backend states unchanged. |
| Practice submission | Bản thu; gửi bản thu; Hạn gửi bản thu (narrow column: Hạn gửi) | Submission, attempt, nộp, nộp bài, hạn nộp | “Lần gửi” only when distinguishing attempts. |
| Voice part | Bè; no voice part: Chưa phân bè; menu: Duyệt bè & kỹ năng | Kỹ năng bè, bè từ kỹ năng | The BE stores voice parts as skills; the UI does not say so. |
| Director nomination training | Tập huấn; Gửi đi tập huấn; Khoá tập huấn; Đang tập huấn; Miễn tập huấn; course result Đạt / Không đạt | Đào tạo, cử đi học, khoá học | Owner 2026-12-10. |
| Sunday | Chúa Nhật | Chúa nhật, Chủ nhật | Catalog names typed by the Admin are data and stay as entered. |
| Attendance | Điểm danh | Attendance status | Values: Có mặt, Đi trễ, Vắng có phép, Vắng không phép. |
| `sampleAudio` | Âm thanh mẫu | Audio mẫu | Pending owner confirmation; use the clearer Vietnamese form in new copy. |
| File in a user action | Tệp | File | Keep file extensions and format names unchanged. |
| Liturgical material | Tài liệu tập luyện / Bản nhạc / Lời bài hát | Resource, material | Use the specific material kind when known. |
| Published event | Đã công bố | Published, confirmed | Do not invent a “Đã xác nhận” event state. |
| Draft event | Bản nháp | Draft | |
| Cancelled event | Đã hủy | Cancelled | Use “hủy” consistently; do not use “huỷ”. |
| Review action | Duyệt / Yêu cầu chỉnh sửa / Từ chối | Approve, reject, revise | Status labels must match the backend state; the button can be shorter than the explanation. |

## 4. State copy patterns

### Loading

Use “Đang tải [đối tượng]…” or “Đang tải [nội dung]…”. Keep the object specific: “Đang tải danh sách ca viên…” is preferable to “Đang tải dữ liệu…”.

### Empty

Use “Chưa có [đối tượng].” followed by a next step where one exists. Do not use “No data”, “Empty response” or a blank panel without explanation.

### Error

Use this order:

1. What could not be completed.
2. The reason, when the backend provides a user-safe reason.
3. The recovery action.

Examples: “Không thể tải danh sách ca viên. Vui lòng thử lại.”; “Lễ đã bị hủy, danh sách bài hát chỉ còn xem.”

Network and server failures use the shared copy in `src/lib/api/errors.ts` and `src/shared/ui/ErrorState.tsx`. Feature-specific backend codes stay in feature error maps.

### Permission

Name the missing permission and the safe next step: “Bạn không có quyền thực hiện thao tác này. Nếu cần, hãy liên hệ Quản trị viên giáo xứ.” Do not show a bare `403`.

### Success

Say what changed and who will be notified when that is a real consequence: “Đã ghi nhận kỹ năng. Ca viên sẽ nhận được thông báo.” Do not say only “Operation completed”.

## 5. Audit findings and rollout

### Fixed in this pass

- Standardized operational copy for the same `LiturgicalEvent` so pages and feature errors use one word instead of switching to “Sự kiện” (later replaced by “lễ” / “Lịch lễ” in the Catholic-choir pass below).
- Replaced choir-member references in participation and roster actions with “ca viên”.
- Replaced user-facing “Audio mẫu” / “Trình phát audio” with “Âm thanh mẫu” / “Trình phát âm thanh” in the library and practice surfaces.
- Kept API codes, enum values, route names, request payloads and technical identifiers unchanged.
- Preserved the owner-approved “Xác nhận hộ” behavior for past events; its test/demo warning remains required.

### Catholic-choir pass (2026-12-10)

- Applied the owner-approved vocabulary above across pages, feature error maps, activity-log labels and tests: “lễ” / “Thánh lễ” / “Lịch lễ”, the practice review words, participation answers, personnel wording, voice parts and nomination training.
- Removed “Admin”, “máy chủ” and “cấu hình” from user-facing attendance copy; unified “Chúa Nhật”, “Thánh lễ”, “lời bài hát” and the “hoá / khoá” spelling.

### Still to review in a later pass

- “Âm thanh mẫu” is clearer Vietnamese but needs owner confirmation before it becomes a product-wide term for all documentation and Mobile copy.
- Notification titles and content originate from the backend in some flows. The Web must not rewrite those strings without a backend contract or an explicit owner decision.
- Any domain term not present in the BE contract or business documents stays marked for confirmation; agents must not infer a Catholic liturgical term from general knowledge.

## 6. Review checklist

Before merging copy changes:

- The term matches this glossary and the relevant business document.
- The sentence says what happened and what the user can do next.
- Loading, empty, error, permission and success states remain distinct.
- Copy is short enough for the existing responsive layout at `1366×768`, `1440×900` and `1920×1080`.
- No API contract, identifier, backend status or business logic changed.
- Tests, typecheck, lint and build are run and reported honestly.
