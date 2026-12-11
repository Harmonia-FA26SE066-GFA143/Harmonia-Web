# Roles and Permissions

Cleaned 2026-10-20 against Harmonia-BE `main@a6af23e`; re-checked through 2026-11-10 at `main@d74096c`, and 2026-12-03 at `main@48b3a5d`, and 2026-12-11 at `main@3df4043`. Where the BE covers a behavior it decides (owner decision 2026-10-07); owner decisions below stay only where the BE says nothing.

## EXPLICIT — Report 1 LI-02, FE-01–FE-54

Report 1 requires a valid registered account and says system functions are provided according to the user's assigned role (LI-02). FE-48 names these assignable roles: Parish Priest/Liturgy Committee, Choir Director, Choir Member, and Admin.

- Priest: weekly program work and song-list review/decision, preparation status, reports, and notes (FE-15–FE-23).
- Choir Director: member management, skill approval, rehearsals, music library, song proposals, participation requests, roster workflow, practice assignments/evaluation, attendance, and progress tracking (FE-24–FE-46).
- Choir Member: profile, skills, event responses, approved music, materials, practice submission, feedback, and history (FE-01–FE-14).
- Admin: user accounts, role assignment, configuration, reports/exports, and activity history (FE-47–FE-54).

LI-03: skill declarations, song-list approval, roster finalization, and practice evaluation depend on authorized users and are not fully automated.

## BE contract (verified `a6af23e`, re-checked `9b1f587`)

- **Four roles**: `Admin`, `ParishPriest`, `ChoirDirector`, `ChoirMember`. **One role per account** (`User.RoleId`). Instrumentalist is not a role: it is a Choir Member with instrument skills (owner decision C3). Liturgy Committee is not a separate role.
- **No direct account self-registration.** `AuthController` has no register endpoint. An anonymous visitor may submit a choir-join request through `POST api/member-registrations`; only the Admin can accept it and create the Choir Member account (`MemberRegistrationsController.cs:16-42`). The Admin may also create accounts directly with a role (`UsersController.cs:27-30`). In both cases the BE generates a first password and emails it; the account must replace it at the first sign-in (`isPasswordChangeRequired`). Password reset by email link and Google sign-in (existing active accounts only) remain separate flows.
- **Only the Admin** creates, edits (email, name, phone), deactivates or reactivates accounts and assigns roles (`UsersController.cs:14-15`). The Admin cannot deactivate or change the role of their own account, and the last active Admin cannot be deactivated or moved to another role (`UserService.cs:116-124, 149-157`). A role change or deactivation revokes the user's sessions. When a Choir Member gets another role, their member profile is kept for its history but set Inactive and removed from every choir; it can no longer be edited (`409 MEMBER_NOT_ACTIVE`), and member-profile rows carry `roleName` so the Web can tell (`UserService.cs:211-226`, `MemberProfileService.cs:117-119`, `9b1f587`).
- **Director handover** (`9f89eea`): the Admin cannot remove the `ChoirDirector` role or deactivate a user who still leads any choir or substitutes at an upcoming non-cancelled event; the API returns 409 `USER_STILL_DIRECTING`. Assign another choir director and replace any event substitute first. Changing a choir's director notifies the old and new directors with `ChoirChanged`; moving a Choir Member to another role notifies the directors of the choirs they leave.
- **Every user** edits their own full name and phone (`PUT /api/auth/me`) and replaces or removes their own picture (`PUT` / `DELETE /api/auth/me/avatar`, `.jpg`, `.jpeg`, `.png`, `.webp` ≤ 2 MB, `90af733`); email changes go through the Admin.
- **Choir Director** (`90af733`): reads the preparation status of the events their choirs serve (B41) and records rehearsal takes (B43).
- **Choir Member on the web** signs in but only sees the message to use the mobile app (Web `LoginPage.tsx`). The public join-request form is not an account sign-up or an authenticated Choir Member surface.
- **Reports** (`ReportsController.cs`, `446f429`, `718696c`): service history and song usage for the Parish Priest and the Admin; user activity and the list of exports for the Admin only; rehearsal attendance, participation and assignment completion, their export and the activity trend, for the Admin and the Choir Director; report columns for every role that reads reports.
- **Song classification and roster tiers** (`d1ca63e`): the Admin edits the people a liturgical slot always needs (`PUT api/lookups/liturgical-slots/{id}/requirements`; every role reads) and the song theme tree; the Parish Priest and the Choir Director read song suggestions and an event's whole-service roles; the lead choir's director sets those roles, notes assignments and finalizes the whole-service lines early (`LookupsController.cs:141-151`, `LiturgicalEventsController.cs:99-120`, `ServiceRostersController.cs:55-66`).
- **Authorization** is `[Authorize(Roles = …)]` per endpoint; the Web hides what a role cannot do but the BE is authoritative.
- **Choirs (D8, `718696c`)**: only the Admin creates and edits choirs and sets each choir's one director (`ChoirsController.cs:17-30`, `ChoirService.cs:22-80`, `CHOIR_DIRECTOR_INVALID`). The Admin and the Parish Priest see every choir, a Choir Director only the choirs they direct; another director's choir answers `404 CHOIR_NOT_FOUND` (`ChoirsController.cs:15`, `ChoirService.cs:45-50, 284-291`). The Parish Priest sets the choirs serving an event and its lead choir (`LiturgicalEventsController.cs:83-91`); the Choir Director only reads them. A choir's members are listed, added and taken out by the Admin and its director (`ChoirsController.cs:37-51`); both search member profiles to add them (`MemberProfilesController.cs:39-40`, `c091c07`).
- **Choir scope (D8, `718696c`)**: on an event served by several choirs only the director of the lead choir writes; the others read and get `403 CHOIR_NOT_LEAD`. With choirs but no lead, the director of any serving choir writes; an event with no choir is open to every Choir Director as before (`ChoirScopeService.cs:59-96`). Since `ff72860` a **substitute director** named by the Parish Priest for one choir of one event holds that choir's director rights on that event only (`IsDirectedBy`); the choir's own director keeps theirs.
- **Added 2026-11-05 to 2026-11-07** (`d550665`): confirming every open participation request is the lead choir's Choir Director (`EventParticipationsController.cs:31-37`); setting a substitute director is the Parish Priest (`LiturgicalEventsController.cs:100-105`); the automatic score of a submission is the Choir Director (`PracticeSubmissionsController.cs:34-38`) and of a recording before submitting the Choir Member (`PracticeAssignmentsController.cs:81`); `GET api/music-materials/{id}/score` is open to every signed-in role (`MusicMaterialsController.cs:82-85`).
- **Public member registration** (`c7b514d`): an anonymous visitor submits a name and contact details; only the Admin lists, accepts or deletes registrations. Accepting creates a Choir Member account (`MemberRegistrationsController.cs:16-42`).
- **Director succession** (`9c2d074` to `717e8d1`): the Parish Priest or a Choir Director nominates an eligible member; the nominator withdraws a pending one (the nominee cannot, `DirectorNominationService.cs:99-112`, re-checked `48b3a5d`), the Parish Priest approves/rejects/cancels, records or waives training, and the Admin performs the final appointment. Visibility and transitions are enforced by the service, not inferred by the Web (`DirectorNominationsController.cs:15-96`).

## INTERPRETATION

Role-based access enforcement is an interpretation of LI-02; Report 1 does not specify the enforcement mechanism.

## Open (BE silent)

Fine-grained resource permissions, delegated or temporary roles, and whether the Priest and a Liturgy Committee are separate identities are not modelled. Track needs in `docs/tbd-backlog.md`.

## Re-checked at BE `main@48b3a5d` (2026-12-03)

- **Choir join requests:** `/api/choir-join-requests` (`ChoirJoinRequestsController.cs`). A member's request is answered by the choir's director or the Admin (reason required to reject); an invitation is answered by the member and withdrawn by its creator (`ChoirJoinRequestService.cs:224-231`). Web: "Yêu cầu vào ca đoàn" for the Choir Director (own choirs) and the Admin. Since `822b0d7` several requests are answered in one call, `POST …/bulk-approve` `{ ids }` and `…/bulk-reject` `{ items: [{ id, reason }] }` (1–50, Admin and Choir Director, `ChoirJoinRequestsController.cs:37-49`), each row like the single call, answer `{ succeeded, failed: [{ id, code }] }` (`ChoirJoinRequestService.cs:163-190`). Web: the screen is grouped by choir with "Nhận tất cả" and "Từ chối tất cả" per choir.
- **Deactivated account (`48b3a5d`):** its access token is refused at once with 401 `AUTH_TOKEN_INVALID`; a Choir Member's profile turns Inactive and leaves upcoming invitations and rosters (`UserService.cs:227-237`). Web: the Admin's confirmation says so.

## Re-checked at BE `main@5c02ca9` (2026-12-04)

- **Director succession:** the Parish Priest cancels a nomination that is `Approved`, `InTraining` or `Trained` (B74, `DirectorNominationService.cs:186-200`), so a member is never stuck; the eligibility answer says `hasOpenNomination` (B75, `DirectorNominationStatsDto.cs:50`).
- **Full name** is required on `POST/PUT api/users` and `PUT api/auth/me` (B78).

## Re-checked at BE `main@3df4043` (2026-12-11)

- **Member list scope (`cdfd99d`, B83):** a Choir Director reads the members of their own choirs and members in no choir; `eventId` lists every serving choir; `choirId` narrows (`MemberProfileService.cs:96-105`).
- **Director training (`20f6307`):** the certificate upload moved from the Parish Priest to the member in training (`DirectorNominationsController.cs`, `ChoirMember`); "Passed" needs the certificate (`DIRECTOR_TRAINING_CERTIFICATE_MISSING`); the Priests are notified of an upload. Web: no upload for the Priest, "Đạt" disabled until the certificate is there.
- **AI usage (`50466dd`):** `GET api/reports/ai-usage` and `/ai-usage-logs` are Admin only (`ReportsController.cs:95-108`). Web: "Sử dụng AI" page.
- **First-password email (B80, `7ee2b80`):** a failed send no longer passes silently; Admins get `FirstPasswordEmailFailed`.
