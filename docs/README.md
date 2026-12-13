# Tài liệu Web cho nhóm BE

Thư mục này giúp nhóm BE biết Web đang làm gì và cần bàn gì với BE, đọc trực tiếp sau khi `git pull` repo Harmonia-Web. Nội dung các file viết bằng tiếng Anh để giữ nguyên tên API, mã lỗi và trích dẫn code; file này là bản tóm tắt tiếng Việt.

- Cập nhật lần cuối: 2026-12-13, đối chiếu với Harmonia-BE `main@2e36915` (Web đã theo mọi thay đổi của BE từ `5c02ca9` đến `2e36915`, kể cả những thay đổi hành vi không ghi trong changelog). Thay đổi hợp đồng phía BE ghi ở `docs/api-changelog.md` của repo BE.
- Cách đọc trích dẫn: `File.cs:12-20` là đường dẫn và số dòng trong code BE ở commit trên; `src/...` là code Web.
- Web làm theo BE ở mọi chỗ BE đã quy định (trường, trạng thái, ai được làm gì, mã lỗi). Chỗ BE chưa có thì ghi là cần BE bổ sung, kèm quyết định tạm của owner.

## Đọc theo thứ tự

1. [`tbd-backlog.md`](tbd-backlog.md): **danh sách việc Web cần BE làm.** Mỗi mục có lý do, bằng chứng trong code BE, hướng làm đề xuất và trạng thái (Open / Partial / Done).
2. [`open-business-decisions.md`](open-business-decisions.md): quyết định nào của owner đã nhường cho BE, quyết định nào còn hiệu lực, việc gì còn bỏ ngỏ.
3. [`business/`](business/): Web hiểu từng luồng nghiệp vụ thế nào. Mỗi file có phần "BE contract" (đã đối chiếu code BE) và "Owner decisions still standing" (chỗ BE chưa quy định).
   - [`liturgical-program.md`](business/liturgical-program.md): sự kiện phụng vụ, mùa phụng vụ, công bố, huỷ.
   - [`song-approval.md`](business/song-approval.md): kho bài hát, đề xuất và duyệt danh sách bài hát.
   - [`roster.md`](business/roster.md): nhu cầu nhân sự, gợi ý và chốt phân công.
   - [`rehearsal-attendance.md`](business/rehearsal-attendance.md): xác nhận tham gia, buổi tập, điểm danh, báo cáo theo ca viên.
   - [`practice-submission.md`](business/practice-submission.md): bài luyện tập, bản thu, chấm bài.
   - [`choir-skills.md`](business/choir-skills.md): kỹ năng ca viên và duyệt kỹ năng.
   - [`roles-permissions.md`](business/roles-permissions.md): vai trò và quyền.
   - [`actors.md`](business/actors.md), [`domain.md`](business/domain.md): tổng quan theo Report 1.
4. [`api-conventions.md`](api-conventions.md): các giả định của Web khi gọi API (dạng lỗi, enum, ngày giờ UTC, phân trang, tải file, token). Khi BE đổi một quy ước, Web cần biết.
5. [`stitch-screen-map.md`](stitch-screen-map.md): các màn hình Web theo vai trò và route.
6. [`practice-score-player.md`](practice-score-player.md): phòng luyện tập bản nhạc MusicXML chạy theo âm thanh: kiến trúc, nguồn bản nhạc (`ApiScoreSource` đã nối `GET api/music-materials/{id}/score`), giới hạn đã biết, việc còn lại.

## Cần bàn với BE (các mục còn mở hoặc đang nối phía Web)

Còn mở (đối chiếu `2e36915`, 2026-12-13):

- **B84** — Khi lưu danh sách bài, chép các bè hát bắt buộc (Nam trầm, Nữ trầm, Nam cao, Nữ cao) của bài sang số người cần **của từng bài**. Hiện BE cố ý bỏ nhóm Hát (`SongListRepository.cs:99`). Chốt phần cả buổi lễ vẫn chỉ gồm nhạc cụ; bè chốt cùng các bài.
- **B85** — Gợi ý phân công điền theo thứ tự ưu tiên kỹ năng: nhạc cụ → bè trầm (Nam trầm, Nữ trầm) → bè cao (Nam cao, Nữ cao) → Đơn ca, Đáp ca, Hỗ trợ điều phối; trong cùng mức, chỗ ít người đủ điều kiện điền trước. Đề xuất một số ưu tiên trên kỹ năng do Quản trị viên đặt.
- **B86** (phần còn lại, làm sau) — Ghép tối ưu có trọng số thay cho điền lần lượt từng chỗ, kèm luật mỗi người một bè trong một bài. Hiện một người có thể bị xếp hai bè của cùng một bài, nên chỗ thiếu thật bị che mất. Phần xoay vòng theo kỹ năng giữa các lễ đã xong ở `43899d5`.
- **B82** — Bản ghi minh chứng kỹ năng tới đúng 100 MB như BE công bố phải lưu được, hoặc giới hạn công bố khớp với giới hạn kho lưu trữ. Trên Azure, tệp đúng 100 MB trả `500 INTERNAL_ERROR` (giới hạn vẫn ở `MemberSkillService.cs:28`, `MemberSkillsController.cs:22`).
- **B89–B95** (chấm bài luyện tập tự động, thử trên API đã deploy ngày 2026-12-13; số liệu ở cuối `tbd-backlog.md`):
  - **B89**: tính độ phủ vào điểm. Hiện hát đúng 3 giây được 100 điểm, ngân một nốt được 70.
  - **B90**: nhận ra lệch tông khi hát, như đã làm với nhạc cụ. Hiện hát đúng cả bài nhưng cao hơn 2 nửa cung chỉ được 41 điểm.
  - **B91**: cho chọn đoạn cần tập (từ ô nhịp tới ô nhịp) khi giao bài.
  - **B92**: `aiComment` lúc có lúc không (3 trong 4 lần thử trả `null`); nhờ xem log Gemini và trả kèm lý do.
  - **B93**: Ca trưởng chấm bài nhưng lời AI lại nói với ca viên ("bạn"). Cần viết theo người yêu cầu chấm.
  - **B94**: bè trong bản nhạc tên "P1" thì không so được với bè của ca viên.
  - **B95** (làm sau B89–B91): bản đồ đoạn hay sai. Lưu kết quả chấm và đếm theo ô nhịp, theo bè xem bao nhiêu ca viên hát lệch, để Ca trưởng biết đoạn nào cần tập lại. Chỉ trả số lượng, không nêu tên.
- **B96–B99** (kẽ hở gặp khi thử buổi tập và phân công, 2026-12-13):
  - **B96**: thêm ca đoàn vào lễ đã có buổi tập chung thì BE không kiểm tra trùng giờ với buổi tập riêng của ca đoàn đó. Nên vẫn lưu và trả cảnh báo.
  - **B97**: lỗi `REHEARSAL_CHOIR_TIME_CONFLICT` chưa cho biết trùng với buổi nào, của ca đoàn nào. Nhờ trả thêm `details`.
  - **B98**: lễ có nhiều ca đoàn thì tiến độ chuẩn bị tính cả buổi tập của ca đoàn khác, nên ca viên bị coi là vắng. Chỉ nên đếm buổi của ca đoàn mình và buổi chung.
  - **B99**: một ca viên có thể bị xếp hai bè trong cùng một bài, cả khi gợi ý lẫn khi thêm tay. Cần mỗi người một bè trong một bài; chơi đàn kèm hát vẫn được.

Đã xong ở đợt 12–13/12, Web đã nối:

- **B88** (`9ff9c16`): danh sách bài hát trả kèm `liturgicalSlots`. Kho bài hát hiện phần phụng vụ của mọi bài đã phân loại, không cần lọc.
- Loại bài tập `kind` (`efb7e02`): form giao và sửa bài có ô "Loại bài tập"; mã `PRACTICE_SCORING_NOT_APPLICABLE` có câu báo, mã cũ `PRACTICE_SCORING_NOT_SUPPORTED` đã gỡ.
- Đánh giá tự động (`efb7e02`, `2e36915`): nhạc cụ hiện điểm hợp âm; cảnh báo khi ca viên hát theo bè khác hoặc cả bản thu lệch tông.
- Lịch tập (`afea405`): có câu báo cho `REHEARSAL_CHOIR_TIME_CONFLICT`.

Đã xong ở đợt 11/12, Web đã nối:

- **B87** (`822b0d7`): `bulk-approve` và `bulk-reject` cho yêu cầu vào ca đoàn (tối đa 50, từ chối cần lý do từng dòng). Web gom màn yêu cầu theo ca đoàn, có "Nhận tất cả" và "Từ chối tất cả" cho từng ca đoàn; màn duyệt kỹ năng gom theo ca viên, có "Duyệt cả N kỹ năng".
- **B86** phần xoay vòng (`43899d5`): gợi ý phân công chọn trước người lâu chưa phục vụ kỹ năng đó nhất. Hợp đồng không đổi, Web không phải sửa.
- **B80** (`7ee2b80`): tạo tài khoản và duyệt đăng ký trả `isFirstPasswordEmailSent`, Quản trị viên nhận thông báo khi email mật khẩu lỗi. Web cảnh báo và chỉ cách dùng "Quên mật khẩu?".
- **B81** (`afff993`): sự kiện trả tên mùa, loại lễ, loại nghi thức, danh mục, kể cả mục đã tắt. Web dùng khi danh mục không còn mục đó.
- **B83** (`cdfd99d`): Ca trưởng chỉ thấy ca viên ca đoàn mình và ca viên chưa có ca đoàn; lọc theo `choirId`; theo `eventId` vẫn thấy mọi ca đoàn phục vụ. Web thêm ô lọc ca đoàn, và trang phân công, xác nhận tham gia, điểm danh buổi tập chung đọc ca viên theo lễ.
- Thêm (changelog 10–11/12): gợi ý phân công bỏ AI; nhạc cụ chỉ khai và xếp cho cả Thánh lễ; bè có giới tính chỉ nhận ca viên đúng giới; ca viên tự nộp chứng chỉ tập huấn, Cha xứ chỉ ghi Đạt khi có chứng chỉ; lọc luyện tập theo ca đoàn, kỹ năng, tên; đánh giá tự động có đoạn lệch và nhận xét AI; trang "Sử dụng AI" cho Quản trị viên; mã `AI_QUOTA_EXCEEDED`; form đăng ký báo email đã có tài khoản.

Các mục trước đó: B57, B72–B75, B77–B81, B83, B87, B88 đã xong và Web đã nối; B76 BE quyết không làm; B52, B53 Web đã nối.

Các việc BE cần xem (không phải mục backlog, chi tiết ở cuối `tbd-backlog.md`):

- Tài liệu lệch code: `docs/api.md:2265` và changelog 2026-12-13 ghi `KeyShift.amount` là "số cung", nhưng code tính theo **nửa cung** (`PracticeAudioScorer.Chords.cs:173-193`). Web làm theo code; nhờ BE sửa tài liệu.
- Trước khi deploy `efb7e02` cần chạy migration thêm cột `PracticeAssignments.Kind`.
- `POST api/event-participations/confirm-all` không kiểm tra sự kiện đã qua (có chủ ý, để demo). Owner quyết ngày 2026-12-04: giữ như vậy; Web vẫn hiện nút "Xác nhận hộ" sau lễ, kèm nhắc "chỉ nên dùng khi chạy thử". BE không cần đổi.
- Quy ước giờ (owner 2026-12-04, chi tiết ở `api-conventions.md`): ngày + giờ của sự kiện là giờ giáo xứ, Web đọc là `+07:00` trước khi so với `DateTime` (giờ kết thúc buổi tập, hạn nộp bài).
- Changelog BE (`docs/api-changelog.md`, mục mới nhất 2026-11-18) còn thiếu: bỏ `level` kỹ năng, thêm `gender` kỹ năng, yêu cầu vào ca đoàn, duyệt nhiều/gán kỹ năng, `preferredChoirId`, `isPassed`, `PRACTICE_ASSIGNMENT_NO_RECIPIENTS`, và các thay đổi của `1040339` (huỷ lễ xoá buổi tập/bài luyện, gỡ ca viên khỏi lễ sắp tới, ghi chú duyệt tối đa 1000 ký tự).
- Trên API đã deploy, ngày phụng vụ nào cũng còn `color = null`; cần Cha xứ đồng bộ lại năm 2026 thì Web mới hiện màu theo ngày.
- Trích lời bằng AI: BE đã tăng thời gian chờ và ghi lỗi Gemini vào log (`e6cf8dd`); Web chưa thử lại trên API đã deploy.

Owner đã chốt ngày 2026-10-27 (ghi ở `open-business-decisions.md`): giữ thứ tự gợi ý bài như BE; giữ cho khai bè S/A/T/B ở vai cả buổi lễ (sẽ thay bằng quyết định 2026-12-11 khi BE làm B84); đề nghị BE chặn phân công trùng giờ (B40, BE đã làm). Owner chốt thêm ngày 2026-12-11: thứ tự điền nhạc cụ → bè trầm → bè cao → đơn ca/đáp ca/điều phối, bè hát theo từng bài, xoay vòng giữa các bài và các lễ (B84–B86).

- Đã xong ở `e86d351` và `5c02ca9` (2026-12-03 đến 04), Web đã nối hết:
  - B72 buổi tập phải kết thúc trước giờ lễ (`REHEARSAL_AFTER_EVENT`, cả khi dời lễ sớm hơn); B73 sửa buổi tập không dời giờ bắt đầu về quá khứ; B74 hủy được đề cử đang/đã đào tạo; B75 `hasOpenNomination`; B77 bài quá hạn sửa được tiêu đề; B78 họ tên bắt buộc; B79 tên người đề xuất danh sách bài; B57 `details.assignmentId` khi chốt lỗi.
  - Phân công: khoá sửa từ giờ lễ, chốt và gửi thông báo tới hết ngày; bảng đã chốt vẫn sửa được trước giờ lễ; `notifiedAt` (Web chỉ chọn sẵn người chưa được báo); chốt là BE tự gửi thông báo nên Web bỏ lời gọi thêm.
  - B52 phản hồi tham gia cập nhật trực tiếp; B53 mời từng ca viên của mọi ca đoàn phục vụ.
  - B76 BE quyết không làm (rủi ro thấp so với chi phí).
- Đã xong đến `48b3a5d` (2026-12-03), Web đã nối hết:
  - B58 mở lại phân công đã chốt; B62 `canManage` trên chi tiết buổi tập; B65 Ca trưởng đọc lễ đã huỷ, kèm lý do huỷ; B66 hạn nộp bài luyện không sau giờ lễ; B67 trạng thái ca viên trong danh sách ca đoàn; B68 lọc "Quá hạn"; B69 lọc bài luyện theo bài hát; B70 ca đoàn trong lịch sử xuất báo cáo; B71 giới hạn ghi chú 500 ký tự và tên nơi cử hành của sự kiện vừa tạo.
  - Thêm: bổ nhiệm Ca trưởng không kèm ca đoàn (`116e177`), khoá điểm danh sau ngày tập (`2e6de91`), xếp ca viên chưa duyệt kỹ năng kèm cảnh báo `hasApprovedSkill` (`08e9a40`), `canLead` trên danh sách sự kiện, chặn sửa lễ đã công bố đã cử hành hoặc bỏ mùa phụng vụ, vô hiệu hoá tài khoản đăng xuất ngay (`48b3a5d`).
  - Owner quyết ngày 2026-12-03: bấm chốt phân công là gửi luôn thông báo phân công (Web gọi `POST api/service-rosters/{id}/notifications` với `memberIds: []` ngay sau khi chốt).

- Đã xong ở `1040339` (2026-11-25): huỷ lễ thì xoá buổi tập chưa diễn ra và bài luyện chưa ai nộp, danh sách buổi tập ẩn buổi của lễ đã huỷ, không huỷ được lễ đã bắt đầu; ca viên chuyển sang không sinh hoạt hoặc đổi vai trò thì bị gỡ khỏi xác nhận tham gia và phân công các lễ sắp tới (phân công đã chốt mở lại, Ca trưởng phụ trách được báo); ghi chú duyệt danh sách bài hát tối đa 1000 ký tự. Web báo trước các hệ quả này ở hộp huỷ lễ, form trạng thái ca viên và form đổi vai trò (PR #333).

- Đã xong ở `8b1de6f` (2026-11-18 đến 21):
  - **Web đã nối xong:** B49 (`14dabd3`, 2 setting mở điểm danh là public), B55 (sinh sự kiện gắn `choirIds`/`leadChoirId`), B56 (`463279d`, dòng điểm danh có `isActive`), B61 (Cha xứ đọc `GET api/event-participations`), B64 (`a395ce0`, mùa phụng vụ gắn `calendarKey`), khoá danh sách bài hát khi lễ đã qua hoặc huỷ (`61b3aa6`), kỹ năng có `gender` (`1e2f8f8`) và bỏ `level` (`d497b1d`), chặn tạo buổi tập trong quá khứ (`ac4a7bb`), giới hạn 429 cho đăng nhập/quên/đặt lại mật khẩu (`14dabd3`), mã lỗi `PRACTICE_ASSIGNMENT_NO_RECIPIENTS` (`a3b6b30`).
  - **Web nối ở PR #333 (2026-11-25):** B54 (ca đoàn của ca viên: Ca trưởng chỉ mời người chưa có ca đoàn, đề cử trong ca đoàn mình, hồ sơ hiện ca đoàn), B59 (sửa và thu hồi bài luyện), B63 (thu hồi kỹ năng trong hồ sơ ca viên), `preferredChoirId` (ô "Ca đoàn mong muốn" ở form đăng ký, `GET api/choirs/public`).
  - **Web nối ở PR #347 (2026-12-04):** B52 (trang Xác nhận tham gia tự cập nhật qua SignalR `ReceiveParticipationChangedAsync`), B53 (drawer "Gửi yêu cầu" lấy ca viên mọi ca đoàn phục vụ bằng bộ lọc `eventId`). Màn yêu cầu/lời mời vào ca đoàn và duyệt nhiều/gán kỹ năng Web đã nối ngày 2026-12-03.

- Đã xong ở `088f30a` (2026-11-13): Cha xứ gọi được `POST api/event-participations`; ca trưởng nhận thông báo vai trò ca đoàn lúc công bố, không còn lúc sự kiện là bản nháp. Web đã nối: công bố xong là mời ca viên của các ca đoàn phục vụ.
- Đã xong ở `e18e49b` và `6c10d65` (2026-11-11 đến 12): B50 (Cha xứ tìm ca viên toàn giáo xứ), B51 (job trích lời bằng AI được lưu), `saintName` trên tài khoản, hồ sơ và đăng ký gia nhập.
- Đã xong ở `d74096c` (2026-11-10): B42 (lời theo mốc thời gian cho audio/score); thumbnail trang đầu bản nhạc trong `SongDto`; `MusicMaterialDto.fileRevision`; notes schema v2 cho bản nhạc tương tác; upload audio hỏng trả `MATERIAL_AUDIO_INVALID`. Web đã nối: lời theo mốc thời gian, thumbnail trên thẻ bài hát, `fileRevision`, thông điệp `MATERIAL_AUDIO_INVALID`.
- Đã xong ở `f449a4b` đến `717e8d1` (2026-11-07 đến 09): chat Cha xứ–Ca trưởng trả danh sách mọi Ca trưởng đang hoạt động, nên B48 đã có nguồn dữ liệu; đăng ký gia nhập công khai; đề cử, đào tạo và bổ nhiệm Ca trưởng. Web hiện mới dùng chat, chưa có các màn đăng ký/đề cử.
- Thay đổi bàn giao Ca trưởng ở `9f89eea` (2026-11-10): đổi role hoặc vô hiệu hoá người còn phụ trách trả `USER_STILL_DIRECTING`; `NotificationType` thêm `ChoirChanged`.
- Đã xong ở `d550665` (2026-11-07): sự kiện bắt buộc ca đoàn và ca đoàn phụ trách; lý do khi gỡ ca đoàn khỏi sự kiện đã công bố; ca trưởng thay thế cho một sự kiện; xác nhận hộ lời mời; chấm điểm tự động bản thu (Web `504a506`, `b906d14`, `2c6ed1f`); bản nhạc tương tác MusicXML (B47) và setting chặn điểm danh trước giờ tập (B49) thêm ở BE, Web đã dùng cả hai. `docs/api-changelog.md` của BE nay đã ghi mục 2026-11-03, API ảnh đại diện và các thay đổi quyền của `c091c07`.
- Đã xong ở `9b1f587` (2026-11-03): B46 (vai trò hiện tại trên từng hồ sơ ca viên; hồ sơ của người đã chuyển vai trò được giữ, ngừng hoạt động, không sửa được); thêm minh chứng ghi âm hoặc clip cho kỹ năng khai báo. Web nối hết ở #289.
- Đã xong ở `90af733` (2026-11-01): B39 (thiếu người trả rỗng), B41 (Ca trưởng đọc tình hình chuẩn bị), B43 (thu âm buổi tập, BE tự quyết: Ca trưởng thu, ca viên nghe trên mobile), B44 (hạn gửi danh sách bài), B45 (màu phụng vụ theo ngày); thêm API mọi phiên bản danh sách bài và ảnh đại diện. Web nối hết ở #265.
- Đã xong ở `d394db4` và `c8ba80f` (2026-10-27 đến 30): B40 (chặn trùng giờ), lời bài hát dạng `.docx` hoặc gõ thẳng, MIDI, trích lời bằng AI, tìm bài theo lời. Web nối hết ở #254, kèm ghi chú từng bài của buổi tập và đăng xuất mọi thiết bị (BE có từ trước). BE đã bổ sung changelog cho đợt này ở `eba5bc9`.
- Đã xong ở `d1ca63e` (2026-10-27): phân loại bài theo phần phụng vụ, cây chủ đề, số người; gợi ý bài; phân công 3 tầng. Web nối ở #223, #225, #227.
- Đã xong ở `c091c07` (2026-10-26): B37 (Cha xứ đọc danh sách ca đoàn), B38 (Admin tìm ca viên). Web nối ở #219.
- Đã xong ở `718696c` (2026-10-25): B10, B24–B28, B31–B36. Web đã dùng hết (B27 ở #215, B31 ở #211).

Chi tiết và bằng chứng của từng mục nằm trong [`tbd-backlog.md`](tbd-backlog.md).

## Cách cập nhật

Phía Web cập nhật thư mục này sau khi sửa code, bằng một lệnh riêng: đối chiếu lại với commit BE mới nhất, đổi trạng thái các mục BE đã làm, thêm mục mới. Mỗi lần cập nhật đi trong một commit hoặc PR riêng, với tiêu đề bắt đầu bằng `docs(be-handoff):`. Ngày và commit BE ở đầu file này cho biết tài liệu đã đối chiếu tới đâu.
