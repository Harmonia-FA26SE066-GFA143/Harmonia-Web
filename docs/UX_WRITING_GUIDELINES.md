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
| `LiturgicalEvent` in operational pages | Chương trình phụng vụ; short: chương trình | Sự kiện, event | “Sự kiện” remains a technical/backend concept and may remain in audit-field context until the owner confirms the report vocabulary. |
| `SongList` | Danh sách bài hát | Song list, danh sách nhạc | |
| `Rehearsal` | Buổi tập | Session, rehearsal | |
| Participation request / response | Xác nhận tham gia; yêu cầu xác nhận tham gia | Request, participation request | Use “phục vụ” only when the sentence needs to explain the liturgical context. |
| `ServiceRoster` | Phân công | Roster, staffing | Use “phân công phục vụ” when the target is not obvious. |
| Practice assignment | Bài tập | Assignment, task | A “bài tập” can have an instruction, due date and submission. |
| Practice submission | Bản thu | Submission, attempt | “Lần nộp” is useful only when distinguishing attempts. |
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

Examples: “Không thể tải danh sách ca viên. Vui lòng thử lại.”; “Chương trình đã bị hủy, danh sách bài hát chỉ còn xem.”

Network and server failures use the shared copy in `src/lib/api/errors.ts` and `src/shared/ui/ErrorState.tsx`. Feature-specific backend codes stay in feature error maps.

### Permission

Name the missing permission and the safe next step: “Bạn không có quyền thực hiện thao tác này. Nếu cần, hãy liên hệ Quản trị viên giáo xứ.” Do not show a bare `403`.

### Success

Say what changed and who will be notified when that is a real consequence: “Đã ghi nhận kỹ năng. Ca viên sẽ nhận được thông báo.” Do not say only “Operation completed”.

## 5. Audit findings and rollout

### Fixed in this pass

- Standardized operational copy for the same `LiturgicalEvent` so pages and feature errors use “chương trình” / “Chương trình phụng vụ” rather than switching to “Sự kiện”.
- Replaced choir-member references in participation and roster actions with “ca viên”.
- Replaced user-facing “Audio mẫu” / “Trình phát audio” with “Âm thanh mẫu” / “Trình phát âm thanh” in the library and practice surfaces.
- Kept API codes, enum values, route names, request payloads and technical identifiers unchanged.
- Preserved the owner-approved “Xác nhận hộ” behavior for past events; its test/demo warning remains required.

### Still to review in a later pass

- Audit-log and report vocabulary may need an owner decision on whether `LiturgicalEvent` should be displayed as “Sự kiện phụng vụ” or “Chương trình phụng vụ” in historical records. This pass does not change the technical audit meaning.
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
