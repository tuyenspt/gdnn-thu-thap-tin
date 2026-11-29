# Thu thập tin GDNN bằng Google Apps Script

Hệ thống tự lấy tin về **giáo dục nghề nghiệp, giáo dục thường xuyên, trung cấp, hệ 9+, liên kết đào tạo với doanh nghiệp** (trọng tâm: thay đổi văn bản quy phạm pháp luật và vi phạm được phản ánh), rồi ghi vào Google Sheet. App di động và dashboard đọc dữ liệu từ Sheet.

## Hệ thống làm gì

| Tác vụ | Lịch | Việc làm |
|---|---|---|
| `chayThuThap` | Mỗi giờ | Lấy RSS của các nguồn *Đang theo dõi* và *Thử nghiệm* (nguồn *Hạ cấp* 6 giờ/lần). Nguồn không có RSS thì tự dò; nếu vẫn không có thì lấy qua Google News `site:tên-miền`. Quét thêm 8 truy vấn Google News theo từ khóa. Lọc trùng, lọc từ khóa, nhờ Gemini phân loại và tóm tắt, ghi vào tab **Tin tức**. Báo mới xuất hiện trong kết quả liên quan thì tự thêm vào tab **Nguồn tin** với trạng thái *Nguồn đề xuất*. |
| `timMangXaHoi` | Mỗi giờ | Gọi **Serper.dev** (kết quả Google Search thật, lọc 24 giờ qua). Danh sách truy vấn gồm 7 cụm từ × 2 nền tảng (`site:facebook.com`, `site:tiktok.com`) cộng tối đa 10 fanpage/tài khoản đã theo dõi; mỗi giờ chạy 8 truy vấn kế tiếp theo vòng xoay (`SOCIAL_QUERIES_PER_RUN`), nên mỗi truy vấn được làm mới khoảng 3 giờ/lần. Mọi link lấy từ kết quả tìm kiếm, không có link do AI tạo. Chỉ ghi bài thuộc nhóm VBQPPL, dự thảo, sửa đổi/bãi bỏ, vi phạm, xử lý thanh tra, hoặc có điểm liên quan ≥ 0,8. Fanpage/tài khoản mới được thêm làm *Nguồn đề xuất*. Bài MXH ghi trạng thái *Chưa kiểm chứng*. |
| `chamDiemNguon` | 23h | Chấm điểm mọi nguồn 0–100 và tự đổi trạng thái. |
| `doGet` | Khi app gọi | API JSON chỉ đọc cho app di động/dashboard. |

### Chấm điểm nguồn (0–100)

- **Tin cậy 30**: cổng `.gov.vn`, Chính phủ, Quốc hội 30; báo trong danh sách gốc 24; `.edu.vn` 20; trang `.vn` khác 15; tài khoản MXH tự phát hiện 10.
- **Liên quan 25**: tỉ lệ tin liên quan trên tin đã quét (30% là đủ điểm).
- **Được duyệt 20**: khi có ≥ 3 tin được người duyệt đánh *Đã duyệt* / *Loại bỏ* thì theo tỉ lệ duyệt; chưa có thì theo điểm liên quan Gemini chấm.
- **Độ sớm 15**: độ trễ trung bình từ lúc đăng đến lúc hệ thống lấy được.
- **Hoạt động 10**: số tin liên quan trong 30 ngày (8 tin là đủ điểm).

### Tự duyệt nguồn

```
Nguồn đề xuất --(≥50 điểm, sau 7 ngày)--> Thử nghiệm --(≥60 điểm, sau 14 ngày kể từ khi thêm và ≥7 ngày thử nghiệm)--> Đang theo dõi
Đang theo dõi --(<40)--> Hạ cấp --(≥55)--> Đang theo dõi
bất kỳ --(<25)--> Tạm dừng --(có tin mới và ≥50)--> Thử nghiệm
Nguồn đề xuất quá 30 ngày chưa đạt 50 --> Tạm dừng
Khớp mẫu rác (cờ bạc, cho vay, tên miền .xyz/.top...) --> Chặn
```

- Tối đa **20 nguồn mới mỗi ngày**. Chỉ thêm nguồn khi đã có ít nhất 1 tin được Gemini đánh giá là liên quan.
- Cột **Khóa trạng thái** = `Có`: hệ thống không tự đổi trạng thái của dòng đó (dùng khi bạn muốn ghi đè).
- Mọi thay đổi ghi ở tab **Nhật ký nguồn**; mỗi lần chạy ghi ở tab **Nhật ký chạy**.

## Cài đặt (khoảng 10 phút, không cần cài gì lên máy)

1. Mở Google Sheet → **Tiện ích mở rộng → Apps Script**.
2. Trong trình soạn thảo, xóa nội dung file `Mã.gs`, dán toàn bộ nội dung [`dist/TatCa.gs`](dist/TatCa.gs), bấm Lưu.
3. Bấm biểu tượng bánh răng **Cài đặt dự án** → đánh dấu *Hiển thị tệp kê khai "appsscript.json"* → mở file `appsscript.json`, dán nội dung [`dist/appsscript.json`](dist/appsscript.json), Lưu.
4. Vẫn ở **Cài đặt dự án → Thuộc tính tập lệnh → Thêm thuộc tính**:
   - `GEMINI_API_KEY` = key "GDNN thu thap tin" lấy từ https://aistudio.google.com/api-keys (tự dán, **không** gửi key qua chat, không ghi vào mã hay Sheet).
   - Tùy chọn `GEMINI_MODEL` (mặc định `gemini-3.8-flash`).
   - `SERPER_API_KEY` = khóa lấy ở https://serper.dev (đăng ký miễn phí, được 2.500 lượt tìm; vào mục *API Key*). Dùng cho phần tìm Facebook/TikTok.
   - Tùy chọn `API_TOKEN` = một chuỗi bí mật bạn tự đặt, app phải gửi kèm khi đọc API.
5. Quay lại trình soạn thảo, chọn hàm `caiDat` → **Chạy** → cấp quyền khi Google hỏi (chọn tài khoản của bạn → Nâng cao → Đi tới dự án).
   Hàm này thêm các cột chấm điểm, tab *Nhật ký nguồn*, *Nhật ký chạy*, bổ sung trạng thái nguồn ở tab *Danh mục*.
6. Chọn hàm `kiemTraGemini` và `kiemTraSerper` → Chạy, để chắc hai khóa dùng được. Sau đó chạy `chayThuThap` một lần và xem tab *Tin tức*.
7. Chọn hàm `batLichChay` → Chạy để bật lịch tự động.

Từ lần sau mở Sheet sẽ có menu **Thu thập tin** để chạy tay từng việc.

> Không cần tài khoản dịch vụ (service account): Apps Script gắn với Sheet chạy bằng quyền tài khoản Google của bạn.

### Bật API cho app di động / dashboard

Trong Apps Script: **Triển khai → Tùy chọn triển khai mới → Ứng dụng web**, *Thực thi dưới dạng*: Tôi, *Ai có quyền truy cập*: Bất kỳ ai. Lấy URL dạng `https://script.google.com/macros/s/.../exec`.

- Tin mới nhất: `.../exec?so=50&token=API_TOKEN`
- Lọc: `&chu_de=Trung cấp`, `&muc_do=Cao`, `&tu_khoa=thông tư`
- Danh sách nguồn và điểm: `.../exec?loai=nguon&token=API_TOKEN`

Looker Studio có thể nối thẳng vào Google Sheet để làm dashboard.

## Cài đặt bằng clasp (cho người quen dòng lệnh)

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json   # dán Script ID: Apps Script > Cài đặt dự án > Mã tập lệnh
clasp push
```

Muốn GitHub tự đẩy mã mỗi khi sửa nhánh `main`: thêm 2 secret `CLASPRC_JSON` (nội dung `~/.clasprc.json` sau khi `clasp login`) và `SCRIPT_ID` trong *Settings → Secrets and variables → Actions*. Xem [.github/workflows/deploy.yml](.github/workflows/deploy.yml). Cần bật *Google Apps Script API* tại https://script.google.com/home/usersettings.

Sau khi sửa file trong `src/`, chạy `./build.sh` để cập nhật `dist/TatCa.gs`.

## Cấu trúc mã

| File | Nội dung |
|---|---|
| `src/Config.gs` | Từ khóa, truy vấn Google News, chủ đề MXH, ngưỡng điểm, mẫu nguồn rác. **Sửa ở đây** khi cần chỉnh. |
| `src/Collector.gs` | Tác vụ thu thập mỗi giờ, tự thêm nguồn |
| `src/Social.gs` | Tìm Facebook/TikTok qua Serper |
| `src/Serper.gs` | Gọi Serper.dev (Google Search API) |
| `src/Scoring.gs` | Chấm điểm và tự đổi trạng thái nguồn |
| `src/Gemini.gs` | Gọi Gemini: phân loại/tóm tắt |
| `src/Feeds.gs` | Đọc RSS/Atom, dò RSS, Google News |
| `src/SheetStore.gs` | Đọc/ghi Sheet theo tên cột |
| `src/Setup.gs` | Cài đặt, menu, lịch chạy |
| `src/Api.gs` | API JSON cho app |

## Giới hạn cần biết

- **Facebook, TikTok**: Serper chỉ thấy nội dung công khai mà Google Search đã lập chỉ mục, thường chậm vài giờ đến vài ngày và không đầy đủ. Không đọc được nhóm kín. Muốn đầy đủ hơn cần dịch vụ social listening hoặc API chính thức của Meta.
- **Google News**: link bài là link chuyển hướng của Google News (bấm vẫn mở đúng bài).
- **Thư viện Pháp luật, LuatVietnam**: không cào trực tiếp (dòng có ghi chú "Không cào"), chỉ lấy tiêu đề qua Google News.
- **Hạn mức Apps Script** (tài khoản Gmail thường): mỗi lần chạy tối đa 6 phút, tổng 90 phút/ngày, 20.000 lượt gọi URL/ngày. Hệ thống tự dừng ở 4,5 phút và để phần còn lại cho lần sau.
- **Chi phí Gemini**: khoảng 4 lượt phân loại mỗi giờ + vài lượt cho MXH mỗi ngày, không dùng Google Search grounding.
- **Chi phí Serper**: 8 lượt/giờ = 192 lượt/ngày (≈ 5.800 lượt/tháng), trần cứng `SERPER_MAX_PER_DAY` = 200 trong `Config.gs`. 2.500 lượt miễn phí dùng được khoảng 13 ngày; sau đó gói 50 USD / 50.000 lượt (hạn 6 tháng) đủ cho khoảng 6 tháng. Giảm `SOCIAL_QUERIES_PER_RUN` nếu muốn tiết kiệm.
- **Độ trễ**: Google thường lập chỉ mục bài Facebook/TikTok sau vài giờ đến vài ngày, nên chạy mỗi giờ giúp bắt bài sớm hơn nhưng không phải tức thì.
