# QA_MANUAL — test tay

(midi-audio sẽ điền phần MIDI/Audio ở T-023; feature-dev bổ sung checklist F1–F6.)

## MIDI & Âm thanh

Chuẩn bị: Chrome hoặc Edge trên Windows, MIDI controller cắm USB, loa/tai nghe. Mở trang **Kiểm tra thiết bị** (`DeviceCheckRaw`, `src/io/DeviceCheck.tsx`). Bật “Phát tiếng khi bấm”. Bấm **Bật âm thanh** trước (trình duyệt chỉ cho phát tiếng sau một cú click).

Ghi kết quả: ✅ đạt / ❌ lỗi (ghi vào `docs/BUGS.md` kèm tên đàn, trình duyệt, bước).

### M1. Xin quyền & nhận thiết bị
1. Mở trang lần đầu → Chrome hỏi quyền MIDI → **Cho phép**. Trạng thái = “Sẵn sàng”, danh sách có tên đàn.
2. Bấm vài phím → “Nốt đang giữ” hiện đúng tên nốt (C4 = Đô giữa).
3. Thử chặn quyền (biểu tượng ổ khóa → MIDI → Chặn, tải lại) → trạng thái “Bị từ chối quyền MIDI”, có nút **Kết nối MIDI**; mở lại quyền, bấm nút → nhận đàn, không phải tải lại trang.
4. Firefox/Safari (nếu có): hiện “Trình duyệt không hỗ trợ Web MIDI”, bàn phím máy tính vẫn dùng được.

### M2. Rút / cắm giữa chừng
1. Chọn đàn trong ô **Thiết bị**. Giữ một hợp âm (không pedal), rồi **rút cáp USB** khi đang giữ.
   - Mong đợi: tên đàn biến khỏi danh sách; “Nốt đang giữ” về “—” (không kẹt nốt); không lỗi trên console.
2. Cắm lại (có thể sang cổng USB khác) → trong ~1–2 giây đàn hiện lại và **tự được chọn lại**; bấm phím có tác dụng ngay, không cần tải lại trang.
3. Lặp lại khi đang đạp pedal: sau khi rút, “Pedal” = nhả.
4. Tải lại trang → đàn đã chọn được nhớ (theo tên).

### M3. Ba thế đảo
Với C, F, A♭ (mỗi tone): bấm thế gốc, đảo 1, đảo 2, mỗi lần buông hết rồi bấm.
- “Nốt đang giữ” hiện đủ 3 nốt đúng thứ tự từ thấp lên (vd C E G → E G C → G C E).
- Nếu có màn Chord Drill: mỗi lần bấm chỉ chấm **1** lần (không tách thành 2 hợp âm do bấm lệch tay).

### M4. Rải hai tay + pedal
1. Tay trái bấm nốt bass C2, **đạp pedal**, buông tay trái.
2. Tay phải bấm E4 G4 C5.
   - “Nốt đang giữ”: chỉ E4 G4 C5. “Nốt đang kêu (tính pedal)”: C2 E4 G4 C5. “Pedal: đạp”.
   - Hợp âm gom được (Chord Drill) gồm cả C2.
3. Nhả pedal → “Nốt đang kêu” chỉ còn nốt tay phải đang giữ; tiếng bass tắt.
4. Rải chậm C2 – G2 – E3 – C4 (mỗi nốt cách ~0,3 s) trong khi giữ pedal → sau nốt cuối, tập nốt đang kêu có đủ 4 nốt.

### M5. Mười hợp âm nhanh
Đàn liên tục 10 hợp âm (vd vòng C G Am F C G Am F C G), mỗi hợp âm ~0,3–0,5 s, không pedal.
- Không có nốt kẹt sau khi buông hết (“Nốt đang giữ” = —).
- Màn Chord Drill (khi có): đúng 10 lần nhận hợp âm, không gộp 2 hợp âm làm 1, không tách 1 hợp âm làm 2. Nếu tay bấm lệch > 120 ms bị tách: ghi lại để chỉnh `windowMs`.
- Giao diện không giật (đồng hồ/animation vẫn mượt).

### M6. Đọc độ trễ
1. Bấm ~50 nốt bất kỳ. Đọc “Độ trễ event” và “TB 50 event”.
   - Mong đợi: TB < 10 ms (đây là trễ từ lúc trình duyệt nhận event MIDI tới lúc code xử lý; mục tiêu toàn tuyến bấm → chấm điểm < 30 ms).
2. Mở thêm nhiều tab nặng / bật metronome rồi đọc lại; ghi giá trị.
3. Cảm giác: tiếng piano khi bấm phải “dính tay”. Nếu nghe trễ rõ → ghi lại (có thể do driver âm thanh Windows; thử tai nghe có dây, tắt Bluetooth).

### M7. Âm thanh & cadence
1. Lần đầu bấm **Phát C4**: có thể nghe âm dự phòng (tiếng điện tử) trong lúc “Đang tải tiếng piano…”; khi chuyển “Piano mẫu sẵn sàng” → tiếng piano thật.
2. **Cadence C trưởng**: nghe I–IV–V–I (C – F – G – C), bass thấp + 3 bè quanh Đô giữa, các bè đi liền bậc, kết rõ về chủ âm. Hát được nốt Đô sau khi nghe.
3. **Cadence A thứ**: i–iv–V–i (Am – Dm – E – Am), hợp âm V có G♯ (nghe “kéo” về Am).
4. Kiểm tra tông: đàn C4 trên đàn thật cùng lúc với C4 phát ra → cùng cao độ (không lệch).
5. Kéo **Âm lượng** 0 → 100%: tiếng nhỏ/to tương ứng, 0% là im; áp dụng cả metronome.
6. Bấm **Dừng** giữa cadence → im ngay.
7. Ngắt mạng (DevTools → Offline) và tải lại trang khi chưa từng tải mẫu → vẫn nghe âm dự phòng, trạng thái “Dùng âm dự phòng”.

### M8. Metronome đều khi đổi tab
1. **Bật metronome 80**. Nghe 8 ô nhịp: phách 1 có tiếng cao hơn (nhấn), các phách đều.
2. Chuyển sang tab khác (YouTube…) 30 giây, rồi thu nhỏ cửa sổ 30 giây → tiếng click **vẫn đều**, không khựng, không dồn dập.
3. Quay lại tab → số “Phách” trên màn hình chạy đúng, khớp với tiếng.
4. Vừa chạy metronome vừa đàn trên MIDI → click không bị lệch khi bấm nhiều nốt.

### M9. Bàn phím máy tính (fallback)
1. Bật “Dùng bàn phím máy tính”. A S D F G H J K L ; = C4 … E5 (phím trắng), W E T Y U O P = phím đen.
2. Z/X hạ/nâng quãng tám; giữ phím rồi đổi quãng tám, buông → không kẹt nốt.
3. Bật bộ gõ tiếng Việt (Unikey/Telex) → phím vẫn ra đúng nốt.
4. Click vào một ô nhập chữ rồi gõ → **không** phát nốt.
5. Giữ phím A rồi Alt+Tab sang cửa sổ khác → nốt được nhả.
