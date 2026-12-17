# Practice Assignments and Submissions

Cleaned 2026-10-20 against Harmonia-BE `main@a6af23e`; re-checked 2026-10-25 at `main@42e604e`, 2026-10-26 at `main@43dfe31` , 2026-11-07 at `main@d550665` 2026-11-16 at `main@69c9d47` (creation only) and 2026-11-25 at `main@1040339` (edit, withdraw, cancel), and 2026-12-03 at `main@48b3a5d`, 2026-12-11 at `main@3df4043`, and 2026-12-13 at `main@2e36915`, and 2026-12-17 at `main@075a8e0`. Where the BE covers a behavior it decides (owner decision 2026-10-07); owner decisions stay only where the BE says nothing.

## EXPLICIT — Report 1 FE-08–FE-13, FE-41–FE-44, LI-03, LI-05

The Choir Director creates practice assignments for all members, selected skill groups, or individual members (FE-41). Members access sheet music, lyrics, sample audio and rehearsal materials (FE-08), mark materials Learned or Needing more practice (FE-09), and record and submit practice audio (FE-10–FE-11). Submission statuses are **Submitted, Passed, Needs Revision, Overdue** (FE-12). The Director listens to submissions, evaluates them as Passed or Needs Revision and enters feedback (FE-42–FE-44). Members view feedback and history (FE-13–FE-14); the Director tracks progress for upcoming events (FE-46).

Evaluation is manual (LI-03, LI-05); advanced AI performance analysis is excluded (EX-05).

## BE contract (verified `a6af23e`, re-checked `43dfe31`)

- **Statuses**: `SubmissionStatus` = `Submitted`, `Passed`, `NeedsRevision`, `Overdue` (`SubmissionStatus.cs`). Assignment audience: `All`, `SkillGroup`, `Individual` (`AssignmentScope.cs`).
- **Endpoints**: `api/practice-assignments` (create, list, mine, submissions) and `api/practice-submissions` (list, detail, feedback, comments, mine) (`PracticeAssignmentsController.cs`, `PracticeSubmissionsController.cs`). Learning progress per material is `LearningStatus` = `NotStarted`, `NeedsPractice`, `Learned`.
- The Director's feedback and comments are the BE's review model; follow the DTOs rather than a separate "review" entity.
- **Choir** (D8, `718696c`): an assignment needs `choirId`, with the same checks as a rehearsal (`CHOIR_NOT_FOUND`, `CHOIR_INACTIVE`, `CHOIR_NOT_SERVING_EVENT`); every audience stays inside that choir (`CreatePracticeAssignmentRequest.cs:7-11`, `PracticeAssignmentService.cs:50-57`). A Choir Director sees and reviews only assignments and submissions of their choirs (`PracticeSubmissionService.cs:25-59`).
- **Automatic score** (`5dc9d03`, advisory, never stored): the Choir Director can score a submitted recording (`POST api/practice-submissions/{id}/score`, `PracticeSubmissionsController.cs:34-38`) and a Choir Member a recording before submitting it (`POST api/practice-assignments/mine/{id}/score`, `PracticeAssignmentsController.cs:81`, file `.mp3`, `.m4a`, `.wav`). The recording is compared with the MIDI material of the assignment: `score` 0–100 (singing: 70% pitch, 30% rhythm; since `efb7e02` an instrument: 60% chords, 40% rhythm), `pitchScore`, `rhythmScore`, `coveragePercent`, `trackName` (`PracticeAudioScoreResponse.cs`). Errors: 422 `PRACTICE_AUDIO_UNREADABLE`, and 422 `PRACTICE_REFERENCE_MISSING` when no MIDI material is attached (`PracticeSubmissionService.cs:22-40`, `ErrorStatusMap.cs:194-195`). The grade stays the Director's (BR-11 and LI-05 unchanged).
- **Materials**: several per assignment, in order (`materialIds`; `materialId` is the first) (`CreatePracticeAssignmentRequest.cs:17-24`).

## Owner decisions still standing (BE silent)

- **Overdue**: a submission is overdue when its deadline has passed and the member has no Passed result; assignments therefore have a deadline.
- **Assignment** belongs to one liturgical event and one song of its approved song list; it has a title, instructions, a deadline (date and time) and an audience chosen among members who confirmed participation.
- **Resubmission**: after Needs Revision a member may submit again until the deadline; earlier submissions are kept.
- **Feedback** is required for Needs Revision and optional for Passed.
- Audio format, length and size are not decided (5a.3 fixes only sample audio as MP3).

## Open questions (the BE decides where it covers them; the rest belong in [`tbd-backlog.md`](../tbd-backlog.md))

Whether a submission made before the deadline but not reviewed by then is Overdue; whether the Director may change a result after the deadline; whether the audience follows later confirmation changes; deadline limits (future only, before the Mass); editing or deleting assignments; reminders to members who have not submitted.

## Re-checked at BE `main@69c9d47` (2026-11-16, creating an assignment)

- Recipients stay inside the chosen choir: the whole choir, its members holding one of the chosen skills, or chosen members of it (`PracticeAssignmentService.cs:57-131`). An assignment that matches nobody is refused (`PRACTICE_ASSIGNMENT_NO_RECIPIENTS`, `a3b6b30`).
- **Edit and withdraw** (`a3b6b30`, backlog B59): `PUT api/practice-assignments/{id}` changes the title, instruction and due date only (`UpdatePracticeAssignmentRequestValidator.cs`, due date in the future); `DELETE` withdraws it while nobody has submitted (`PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS`) (`PracticeAssignmentsController.cs:24, 32`). Cancelling the event deletes its assignments nobody submitted to (`1040339`). The due date may still fall after the event (backlog B66).

## Re-checked at BE `main@48b3a5d` (2026-12-03)

- **Due before the event (B66, `2e6de91`):** `PRACTICE_DUE_DATE_AFTER_EVENT` (`PracticeAssignmentService.cs:173, 378` at `5c02ca9`); the Web create form validates it. Web fix 2026-12-07: the create form no longer offers a program whose Mass already took place earlier today, since no due date can be both after now and before it; its times are shown on the user's clock, read as `+07:00`.
- **Filter by song (B69):** `songId` on `GET /api/practice-assignments` (`SearchPracticeAssignmentsRequest.cs:11`). Web: song filter on "Bài đã giao".

## Re-checked at BE `main@5c02ca9` (2026-12-04)

- **Editing an assignment** (B77): `PRACTICE_DUE_DATE_IN_PAST` only when the due date changes, as a top-level 400 code (`PracticeAssignmentService.cs:162-166`); an overdue assignment can be retitled.

## Re-checked at BE `main@3df4043` (2026-12-11)

- **Filters (`3df4043`):** `choirId`, `skillId`, `keyword` on `GET api/practice-assignments` and `GET api/practice-submissions`, `keyword` on an assignment's submissions; another director's choir → 404 `CHOIR_NOT_FOUND`. Web: name, choir and skill filters on both lists.
- **Scoring (`d721092`):** the answer adds `issues` (≤ 5 stretches; semitones for Flat/Sharp, % of tempo for Rushing/Dragging) and `aiComment`. Web shows both. (Its 422 `PRACTICE_SCORING_NOT_SUPPORTED` for instruments was removed by `efb7e02`, see below.)

## Re-checked at BE `main@2e36915` (2026-12-13)

- **Assignment kind (`efb7e02`):** `kind` = `Any` (default) / `Vocal` / `Instrument` / `Other` on create (`CreatePracticeAssignmentRequest.cs:33`), on edit where null keeps it (`UpdatePracticeAssignmentRequest.cs:9`), and in the answers. It decides the scoring: singing, chords, or none (422 `PRACTICE_SCORING_NOT_APPLICABLE`, `PracticeSubmissionService.cs:33-43`); `Any` goes by the member's skills. Web: "Loại bài tập" on the create and edit forms.
- **Instrument recordings (`efb7e02`):** `recordingKind` = `Instrument` carries `chordScore`, with `pitchScore` and `trackName` null (`PracticeAudioScoreResponse.cs`). New issues: `WrongChord` (% of chords), `Stopped` (seconds), `KeyShift` (signed semitones, costs no points). Web shows "hợp âm" instead of "cao độ" and the key shift as a warning.
- **Holding the own part (`2e36915`):** a singer is scored against the track named after one of their approved voice parts; `matchedTrackName` and the `WrongPart` issue say when another part fits clearly better (`PracticeAudioScorer.cs:117-149`). Web warns the Choir Director and names both parts.
- **Rhythm (`ca7b275`):** an evenly faster or slower recording no longer loses rhythm points. No Web change.
- **How far the score can be trusted (tried on the deployed API, 2026-12-13):** Web shows the score as a reference only, with a note, below 30% coverage (the Web's choice).

## Re-checked at BE `main@3d32604` (2026-12-13)

- **Score (`886a94d`)**: weighted by the coverage (`PracticeAudioScorer.cs:572`); a song sung in another key is compared in that key and reported as `KeyShift`. `aiComment` is written for whoever asked, `aiCommentError` says why it is missing. Web shows both, and warns on `isTrackVoicePartUnknown` (`bf904ac`).
- **Passage (`bf904ac`)**: measures counted from 1 in written order, on one attached MusicXML score; changed or cleared only while nobody has submitted (409 `PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS`). A score replaced since answers 409 `PRACTICE_REFERENCE_CHANGED` when scoring; the Web explains it and asks the Choir Director to save the passage again.
- **Voice part of each track (`bf904ac`)**: given by the Choir Director on the score; a replaced file clears it.
- **Measure statistics (`ee471be`)**: each member's newest recording scored by the Choir Director, counts only, at least 3 members per measure. Web: consecutive measures where half of the members or more stray are listed as passages to rehearse; the half is the Web's choice.
- The analysis of a Choir Director's scoring is now stored with the submission (`PracticeSubmissionService.cs`); the score itself is still not.

## Re-checked at BE `main@075a8e0` (2026-12-17)

- **AI comment**: one neutral overview for the Choir Director and the member, no times and no list of issues (`GeminiPracticeScoreCommenter.cs:44`); the times stay in `issues`. Superseded: "`aiComment` is written for whoever asked" above.
- **Recordings** up to 100 MB, on submission and on the member's own scoring (`PracticeAssignmentService.cs:30`, `PracticeAssignmentsController.cs`); both are mobile flows.
- **Coverage of a passage**: the reference is cut to the assigned measures before scoring (`PracticeAudioScorer.cs:146-155`), so `coveragePercent` is of the passage. The Web's warning below 30% says "phần được chấm".
