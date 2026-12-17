# Service Roster

Cleaned 2026-10-20 against Harmonia-BE `main@a6af23e`; re-checked 2026-10-25 at `main@42e604e`, 2026-10-26 at `main@43dfe31`, 2026-10-27 at `main@d1ca63e`, 2026-10-31 at `main@d394db4` , 2026-11-01 at `main@90af733` 2026-11-16 at `main@69c9d47` and 2026-11-25 at `main@1040339` (member drop-out), and 2026-12-03 at `main@48b3a5d`, and 2026-12-11 at `main@3df4043` and `main@822b0d7`, and 2026-12-17 at `main@075a8e0`. Where the BE covers a behavior it decides (owner decision 2026-10-07); owner decisions stay only where the BE says nothing.

## EXPLICIT — Report 1 §2, FE-35–FE-40

The Choir Director defines personnel requirements for each song, including numbers of singers per vocal part and required instrumentalists (FE-35). Report 1 describes skill-based roster recommendations (§2); the Director requests suggestions (FE-36), views shortage warnings for missing vocal skills, instruments or roles (FE-37), manually adjusts the suggested roster (FE-38), finalizes the service roster after song-list approval (FE-39), and sends assignment notifications to selected members (FE-40).

## INTERPRETATION — Report 1 FE-36–FE-40

A suggestion is a planning result and not a finalized roster.

## BE contract (verified `a6af23e`, re-checked `90af733`, `RosterService.cs`, `ServiceRostersController.cs`)

- **Roster statuses**: `Draft`, `Suggested`, `Finalized` (`RosterStatus.cs`). Assignments are `Active` or `Replaced` and come from `Suggested` or `Manual` sources.
- **Three tiers** (`d1ca63e`, BE changelog 2026-10-26): choral singing (S/A/T/B) is not assigned, members only confirm participation; **whole-service** roles (organ, guitar, conductor) are set on the event (`GET/PUT api/liturgical-events/{id}/personnel-requirements`, `LiturgicalEventsController.cs:107-120`) and staffed once, with `songListItemId = null`; **song** roles (psalmist, Alleluia cantor, soloist, Passion roles) are set per song list item (`api/song-list-items/{id}/personnel-requirements`). The whole-service requirements accept any active skill, vocal parts included (`EventPersonnelRequirementService.cs:51-52`).
- **A song needs only what the whole service lacks**: a song asking Guitar ×2 where the service has Guitar ×1 is short of one; a song asking no more than the service is covered. Counted on the whole-service **requirement**, so a vacant whole-service role is reported once, on its own line (`RosterService.cs:277-300`). Shortages are computed, never stored (the `RosterShortage` entity was dropped); a whole-service shortage has no song (`songListItemId` and `songTitle` null).
- **One tier per member and skill**: a member holding a skill for the whole service cannot also hold it on a song, and the reverse, in suggestions, in manual adds and in replacements (`ROSTER_ASSIGNMENT_DUPLICATE`, `RosterService.cs:440-446`). An event staffed per song before `d1ca63e` keeps those lines; to move the organist to the whole service, the per-song lines are removed first.
- **Endpoints**: suggestions, shortages, assignments (add, replace, remove, role note), whole-service finalization, finalization, assignment notifications. Suggestions and shortages work **before the song list is approved** when the event has whole-service roles; with neither, suggestions answer `409 ROSTER_SONG_LIST_NOT_APPROVED` and the shortages an empty list (`90af733`, B39; `RosterService.cs:111-120`).
- **Role note** on a line (`PUT …/assignments/{id}/note`, ≤ 200, blank clears it), also accepted when adding or replacing; a replacement without a note keeps the old one (`RosterService.cs:348, 372`). Notifications describe a line as "Organ (cả buổi lễ)" or "Solo - <song>", followed by the note (`DescribeLine`).
- **Whole-service finalization** (`POST …/{id}/whole-service-finalization`, `RosterService.cs:169-195`): locks the whole-service lines before the song list is ready; they can still be **replaced**, but not added, removed or noted (`:428-430`), and their requirements can no longer change (`EventPersonnelRequirementService.cs:39-40`). Notifications can then be sent, for those lines only (`:216-230`).
- **Removing a requirement** that has someone assigned is refused, per song and for the whole service (`409 PERSONNEL_REQUIREMENT_IN_USE`, `SongPersonnelRequirementService.cs:57`, `EventPersonnelRequirementService.cs:61`).
- **Song requirements are pre-filled** when a song list is created or edited: the same song in the same slot keeps what the director left; a new song takes its mandatory library requirements outside the vocal parts plus the slot's defaults (e.g. psalmist for the psalm), the larger count winning; a skill the whole service already staffs is added only when the song needs more (`SongListService.cs:323-360`).
- **Finalization** needs an **approved song list** for the event (`ROSTER_SONG_LIST_NOT_APPROVED`) and every assignment still valid: the member is Active, holds the approved skill, and confirmed participation. It does **not** require zero shortages and asks for no reason; the shortages are returned with the finalized roster. A finalized roster is no longer editable (`RosterService.cs:142-167`), except that the BE itself reopens it to draft when a member drops out: a declined participation (`EventParticipationService.cs:416-417`) or, since `1040339`, a member whose status leaves active or whose account moves to another role; those lines are removed from upcoming events and the lead director is notified (`ChoirService.cs:540, 768-775`; backlog B58 partial).
- **No two events at once** (`c8ba80f`, B40): a member with an `Active` line in another non-cancelled event (any choir) on the same date, starting less than `Roster.EventOverlapMinutes` apart (Admin setting, default 120, 0 = same start only), cannot be added or put in as a replacement (`409 ROSTER_MEMBER_TIME_CONFLICT`, `RosterService.cs:459-462`) and is left out of suggestions (`:514-518`). Only the same date is compared, and finalization does not check again.
- The suggestion is produced by the BE (an AI generator); the Web only shows and applies it.
- Eligibility: only members who answered Confirm for the event and hold an approved matching skill can be assigned. Since D8 they must also belong to a choir serving the event, when it has choirs (`:338-346`).
- **Lead choir** (D8): suggestions, assignments, finalization and notifications are the lead choir's director's (`CHOIR_NOT_LEAD`, `:36, 144, 183, 246, 282, 305`); personnel requirements too (`SongPersonnelRequirementService.cs:34`).

## Owner decisions still standing (BE silent)

None left: the owner's "positions for the whole program (for example conducting, main organ)" is now the BE's whole-service tier (`d1ca63e`).

## Not in the BE (do not build)

The "Finalize Program" action with a required reason when positions are short, locking everything afterwards (Q-10.20–Q-10.21 of `confirmed-decisions-2026-10-01.md`) is not implemented; the BE's roster finalization above is the contract.

## Open questions (the BE decides where it covers them; the rest belong in `tbd-backlog.md`)

Limits on how many positions one member can hold; what happens to an assignment when the member changes the answer or loses the skill before finalization; roster changes while the event is cancelled or past; timing of assignment notifications.

Decided 2026-10-27 (`open-business-decisions.md`): vocal-part counts and warnings (Report 1 FE-35 / FE-37) are set as whole-service requirements; a member assigned to two events at overlapping times is refused by the BE (tbd-backlog B40, done in `c8ba80f`, see the BE contract above).

## Re-checked at BE `main@69c9d47` (2026-11-16)

- A finalization stops at the first line whose member left the serving choirs, is no longer active, lost the skill or withdrew, and names the line in the message only (`RosterService.cs:178-181, 206-209, 226-243`; backlog B57). The Web names the member, skill and song from it.
- After full finalization nothing changes: add, remove, note and replacement all answer `ROSTER_ALREADY_FINALIZED` (`RosterService.cs:349, 395, 455-462`); only a whole-service line locked early can still be replaced. No endpoint reopens a roster (backlog B58).
- A line now says when the member's choir rehearses at the time of the event (`RosterAssignmentDto.HasRehearsalConflict`), and an eligible member serving another event near that time is flagged; the Web shows both and disables the latter in the picker.

## Re-checked at BE `main@48b3a5d` (2026-12-03)

- **Reopen (B58, `08e9a40`):** `POST /api/service-rosters/{id}/reopen` takes a finalized roster, or its locked whole-service lines, back to Draft; members already notified are told it is being adjusted, and re-finalizing tells only newcomers (`RosterService.cs:251-285`). Web: "Mở lại phân công" on the roster page.
- **Unapproved skill (`08e9a40`):** a hand-picked member without the skill approved is accepted; the line carries `hasApprovedSkill: false` (`RosterAssignmentDto.cs:29`). Web lists such members last, marked "chưa duyệt kỹ năng này", and warns on the line.
- **Owner decision 2026-12-03:** "Chốt phân công" finalizes and sends the assignment notices in one confirmation. Web calls `POST /api/service-rosters/{id}/notifications` with `memberIds: []` (every member with a line not notified yet, `SendRosterNotificationsRequest.cs`) right after the finalization; a failed send keeps the finalization and the manual button stays.
- Personnel requirements of a cancelled or past event are refused (`SongPersonnelRequirementService.cs:39-43`); the Web roster page is already read-only on those days.

## Re-checked at BE `main@5c02ca9` (2026-12-04)

- **Changes close at the Mass** (`e86d351`): suggestions, add, replace, remove, role note, reopen and personnel requirements answer 409 `LITURGICAL_EVENT_ALREADY_PASSED` once the Mass has begun (`RosterService.cs:525-531`, `SongPersonnelRequirementService.cs:42-43`, `EventPersonnelRequirementService.cs:37-38`); finalizing and notifications stay open until the end of the day (`:537-543`). Superseded: the earlier "past day" lock above.
- **A finalized roster is still edited before the Mass**, whole or whole-service only: add, replace, remove, note and requirements no longer answer `ROSTER_ALREADY_FINALIZED`; only `suggestions` does (`:56`). Superseded: "A finalized roster is no longer editable" and the whole-service "only replaced" rule above. A member who loses a line they were told about receives "Thay đổi phân công phục vụ".
- **Finalizing announces** every line not told yet (`:192`); `RosterAssignmentDto.notifiedAt` is null until a line is told (`RosterAssignmentDto.cs:26`). Web: no extra `notifications` call after finalizing; a warning counts the members not told yet, and the notice drawer pre-selects them.
- **B57:** a finalization stopped by a line gives it as `details.assignmentId` (`RosterService.cs:182-183, 219-220`); the Web reads it.

## Re-checked at BE `main@3df4043` (2026-12-11)

- **Suggestions without AI (`5bfaa9b`):** fixed rules only (fewest recent services first, spread evenly); `isAiGenerated` and the `Roster.AiSuggestionEnabled` setting are gone. Web: one "Đã gợi ý phân công." message; the Settings page hides an old row of that key.
- **Instruments for the whole service only (`2aaf868`, `782ba4c`):** a song refuses a new instrument requirement (`PERSONNEL_REQUIREMENT_INSTRUMENT_WHOLE_SERVICE_ONLY`, `SongPersonnelRequirementService.cs:57-59`) and an instrument line (`ROSTER_ASSIGNMENT_INSTRUMENT_WHOLE_SERVICE_ONLY`, `RosterService.cs:415-416`); saving a song list adds the songs' mandatory instruments to the whole-service requirements. Web: no instrument in a song's skill list; an old instrument row on a song takes no one.
- **Gender (`136d692`):** a voice part with a gender takes members of that gender only (`MEMBER_SKILL_GENDER_MISMATCH` / `_REQUIRED`, `RosterService.cs:577-581`). Web: such members are listed disabled, with the reason.
- Members of every serving choir are read by `eventId` (`cdfd99d` scopes a Choir Director's own list).

## Re-checked at BE `main@822b0d7` (2026-12-11)

- **Rotation per skill (`43899d5`):** a suggestion ranks the candidates of each slot by the last event where they held that skill inside `Roster.RecentServiceDays` (default 60), never-served first, then by how often they served it (`RosterService.cs:769, 801`; `ServiceRosterRepository.GetRecentSkillServicesAsync`, `:39`); inside one suggestion the member with the fewest lines still comes first (`RosterService.cs:822`). Request, answer and error codes unchanged; no Web change. Superseded: "fewest recent services first" in the `3df4043` section above.
- **Owner decisions 2026-12-11 (BE not yet):** a song's mandatory voice parts become per-song requirements and are finalized with the songs, while whole-service finalization keeps the instruments only (tbd-backlog B84); fill order instruments → Bass and Alto → Tenor and Soprano → solo, psalm and conducting support (B85); rotation between songs and between events, voice parts included (B86). These replace the 2026-10-27 decision to staff vocal parts at the whole-service level once B84 is done.

## Re-checked at BE `main@2e36915` (2026-12-13)

- **Order of the members offered for a line (Web, owner 2026-12-13):** when the Choir Director adds or replaces a member, those with the skill approved come first, then "Sẽ tham gia" before "Chưa chắc", fewer positions in this Mass, more of its rehearsals attended, fewer overdue assignments; the reasons show under the name and members who cannot be picked come last. Rehearsals count as the share attended of the sessions of the member's own choirs (BE `886a94d`, B98). The BE's own suggestion keeps its order.

## Re-checked at BE `main@3d32604` (2026-12-13)

- **Voice parts per song only (`886a94d`)**, superseding the whole-service voice parts above: a whole-service requirement answers 400 `PERSONNEL_REQUIREMENT_VOCAL_SONG_ONLY` (`EventPersonnelRequirementService.cs:51`), an assignment 409 `ROSTER_ASSIGNMENT_VOCAL_SONG_ONLY`. An old manual or locked line stops the suggestion, and any old line the finalization, with `details.assignmentId` (`RosterService.cs:52-57, 250`). Web: not offered for the whole Mass; old ones can only be taken off, with a notice.
- **One voice part per member in a song (`886a94d`)**: 409 `ROSTER_ASSIGNMENT_DUPLICATE`, also at finalization. An instrument with a voice part stays allowed. Web: the member is disabled in the list.
- **Mandatory voice parts of a song are copied** to its requirements when the song list is saved (B84), as the owner asked on 2026-12-11.
- **Suggestions** fill the slots together by tier (instruments, low voices, high voices, the rest), balancing the load and rotating (`RosterMatchingSolver.cs`, B85, B86). Request and answer unchanged.
- **Priority of a skill (`bf904ac`)**: the Admin may move a skill to tier 2, 3 or 4; instruments are always first (`RosterService.cs:884-897`).

## Re-checked at BE `main@075a8e0` (2026-12-17)

- **Both tiers for voice parts and instruments** (BE changelog 2026-12-15), superseding "Instruments for the whole service only" (`3df4043`) and "Voice parts per song only" (`886a94d`) above. New songs keep their library needs per song, voice parts and instruments (`SongListRepository.cs:95-108`).
- **Overlap**: two lines of one member overlap in one song, or when one is for the whole service. Same skill: 409 `ROSTER_ASSIGNMENT_DUPLICATE`; another voice part: `ROSTER_ASSIGNMENT_VOCAL_CONFLICT`; another instrument: `ROSTER_ASSIGNMENT_INSTRUMENT_CONFLICT`; on add, replace and finalization, with `details.assignmentId` at finalization (`RosterAssignmentPolicy.cs:14-21`, `RosterService.cs:213, 583`). Web: the member is disabled with the reason.
- **Singing while playing** is allowed by hand, never suggested; both lines carry `hasRoleConflict` (`RosterAssignmentPolicy.cs:24-30`, `RosterService.cs:669`). Web: "sẽ vừa đàn vừa hát" in the list, "vừa đàn vừa hát" on the line.
- **A song's shortage** is its need less the members actually staffed for the whole service with that skill (`RosterService.cs:367-373`). Superseded: "Counted on the whole-service requirement" in the BE contract above.
- **Load** in suggestions: a whole-service line weighs the number of approved songs, a song line one (`RosterService.cs:832, 858`). The Web ranks the members it offers by the same load ("Đang giữ N lượt bài").
- **Whole-service finalization** needs at least one whole-service requirement, voice parts included (`RosterService.cs:218`). Web button: "Chốt phần Cả Thánh lễ".
- **Owner decisions 2026-12-17 (Web only):** a voice part with a gender lists only members of that gender, those without a gender left out (the BE refuses them, `MEMBER_SKILL_GENDER_MISMATCH` / `_REQUIRED`); members staffed for the whole service are named on every song needing that skill, counted there, and changed only in the whole-service part. Superseded: "such members are listed disabled" in the `3df4043` section.
