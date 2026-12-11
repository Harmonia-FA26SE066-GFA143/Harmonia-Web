# Harmonia Choir Skills

Cleaned 2026-10-20 against Harmonia-BE `main@a6af23e`; re-checked 2026-10-25 at `main@42e604e` , 2026-11-04 at `main@9b1f587` 2026-11-16 at `main@69c9d47` (revocation only) and 2026-11-25 at `main@1040339` (revocation), and 2026-12-03 at `main@48b3a5d`. Where the BE covers a behavior it decides (owner decision 2026-10-07); owner decisions stay only where the BE says nothing.

## EXPLICIT — Report 1 FE-02–FE-04, FE-25, FE-49

Report 1 names Soprano, Alto, Tenor, Bass, Guitar, Organ, Solo Singing, and Psalmist as skills members may declare (FE-03). Members view their assigned vocal/instrument skills and approved capabilities, declare skills, and track each declaration's approval status (FE-02–FE-04). The Choir Director reviews and approves declared skills (FE-25). Admin configures skill categories, including vocal parts, instruments, solo singing, psalm reading, and conducting support (FE-49). LI-03: skill declarations depend on authorized users.

## BE contract (verified `a6af23e`, re-checked `9b1f587`, `MemberSkillService.cs`)

- **Catalog**: skills belong to skill categories ("groups": vocal parts, instruments, …) that the Admin maintains; the skill names above are examples, not a fixed list.
- **Declaration** (Choir Member, mobile): the member must be Active; the skill and its category must be active; one active declaration per skill; an optional level `Beginner` / `Intermediate` / `Advanced`. It starts as `Pending` (`:18-53`).
- **Review** (Choir Director): `GET /api/member-skills/pending` lists Pending declarations, oldest first; approve or reject. Reject requires a reason of at most 500 characters. Only a Pending declaration can be decided, a decision cannot be changed, and another Director's earlier decision stands (`MEMBER_SKILL_ALREADY_REVIEWED`). The member is notified (`:92-135`).
- **Evidence** (`9b1f587`): the member may attach one voice (`.mp3`, `.m4a`, `.wav` ≤ 20 MB) or clip (`.mp4`, `.mov` ≤ 100 MB) to a Pending declaration, on mobile (`PUT /api/member-skills/{id}/evidence`, Choir Member only, `MemberSkillsController.cs:44-57`); a new file replaces the old one (`:92-150`). The Director sees it in the pending list as `evidence` with a short-lived signed `url` (`:232-248`). It is optional: a declaration without evidence can still be decided.
- Statuses: `Pending`, `Approved`, `Rejected` (`ApprovalStatus.cs`). Only Approved skills appear on a member's profile and count for roster eligibility.

## Owner decisions still standing (BE silent)

- Catalog maintenance (2.7): the Admin adds, edits and removes catalog entries (skills and the FE-50 liturgical catalogs).
- Song vocal and instrument requirements are chosen from this catalog.
- Expiration and multiple simultaneous vocal-part declarations are not modelled; do not add them.

## Re-checked at BE `main@69c9d47` (2026-11-16, revocation)

- The Choir Director revokes an approved skill with a required reason of at most 500 characters (`PATCH api/member-skills/{id}/revoke`, `MemberSkillsController.cs:93`, `RevokeMemberSkillRequestValidator.cs`); only an `Approved` skill can be revoked (`MEMBER_SKILL_NOT_APPROVED`, `MemberSkillService.cs:182-184`), the member is notified and so are the lead directors of events it affects (`:201-207`). The id comes from `MemberProfileSummaryDto.approvedSkills[].id` (`MemberSkillSummaryDto.cs:7`, `14dabd3`; backlog B63); the Web offers revoke in the member profile.

## Re-checked at BE `main@48b3a5d` (2026-12-03)

- **Bulk approve:** `POST /api/member-skills/bulk-approve` `{ ids }` reviews each row on its own and answers `{ approved, failed: [{ id, code }] }` (`MemberSkillService.cs:88-107`). Web: "Duyệt kỹ năng" groups the pending skills by member (owner request 2026-12-11); a member with two or more has "Duyệt cả N kỹ năng", which sends that member's ids (a page holds 50, the request limit, `ApproveMemberSkillsRequestValidator.cs:11`).
- **Assign:** `POST /api/member-skills/assign` `{ memberId, skillId }` saves an Approved skill the Choir Director heard and notifies the member (`MemberSkillService.cs:55-85`; refusals `MEMBER_NOT_ACTIVE`, `SKILL_INACTIVE`, `MEMBER_SKILL_GENDER_*`, `MEMBER_SKILL_ALREADY_DECLARED`). Web: "Ghi nhận kỹ năng" in the member profile, Choir Director only.
