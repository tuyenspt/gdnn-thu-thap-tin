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

## App điện thoại "Tin GDNN" (Android và iPhone)

App nằm ở thư mục [`app/`](app/). Đây là ứng dụng web cài được (PWA): mở một đường link trên điện thoại rồi thêm vào màn hình chính, app có biểu tượng riêng, chạy toàn màn hình, xem được tin đã tải khi mất mạng. Không cần lên Google Play/App Store, không cần tài khoản nhà phát triển.

Chức năng: **trang chủ Tổng quan** dạng dashboard (tin mới 24 giờ, tin mức Cao, tin chờ duyệt, nguồn đang theo dõi; danh sách *Cần chú ý*; xu hướng 14 ngày theo mức độ; tỉ lệ báo chí/Facebook/TikTok/người gửi; ô theo nhóm tin; chủ đề, địa phương, nguồn đưa tin nhiều; bấm vào số liệu nào cũng mở Bảng tin đã lọc sẵn), bảng tin (lọc theo mức độ, loại tin, chủ đề, kênh, trạng thái duyệt; tìm kiếm không dấu), mở/chia sẻ bài gốc, **Duyệt / Loại bỏ** tin (kết quả dùng để chấm điểm "Được duyệt" của nguồn), **Gửi link** Facebook/TikTok/báo, màn hình **Theo dõi** (số tin theo ngày, loại, mức độ, kênh; nguồn theo trạng thái; nguồn điểm cao; các lần chạy và lỗi), thông báo đẩy qua app ntfy.

### Bước 1. Bật API trong Apps Script

1. **Cài đặt dự án → Thuộc tính tập lệnh**, thêm:
   - `API_TOKEN` = một chuỗi bí mật tự đặt (ví dụ 20 ký tự ngẫu nhiên). Bắt buộc nếu muốn app gửi link và duyệt tin.
   - Tùy chọn `NTFY_TOPIC` = tên kênh thông báo khó đoán, ví dụ `gdnn-7f3k9q2m` (xem Bước 3).
   - Tùy chọn `APP_URL` = địa chỉ app (Bước 2), để bấm thông báo mở được app.
2. **Triển khai → Tùy chọn triển khai mới → loại Ứng dụng web**. *Thực thi dưới dạng*: **Tôi**. *Người có quyền truy cập*: **Bất kỳ ai**. Bấm Triển khai, cấp quyền, chép **URL ứng dụng web** dạng `https://script.google.com/macros/s/…/exec`.
3. Mỗi lần dán mã mới vào Apps Script: **Triển khai → Quản lý các bản triển khai → bút chì → Phiên bản: Phiên bản mới → Triển khai**. URL giữ nguyên.

Địa chỉ Ứng dụng web đã gắn sẵn trong `app/app.js` (`DEFAULT_API`), nên người dùng mở app là đọc được tin, không phải cài đặt gì. Đọc tin và gửi link (tối đa `LINK_PER_DAY` = 50 link/ngày, ghi *Chưa kiểm chứng*) không cần token; **duyệt / loại bỏ tin luôn cần `API_TOKEN`** (nhập ở mục *Nâng cao* trong tab Cài đặt). Muốn khóa lại: `READ_NEEDS_TOKEN = Có` (đọc cần token), `LINK_NEEDS_TOKEN = Có` (gửi link cần token). Nếu tạo bản triển khai mới (URL mới) thì sửa `DEFAULT_API`.

### Bước 2. Đưa app lên mạng (GitHub Pages)

Workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) tự đưa thư mục `app/` lên GitHub Pages mỗi khi `app/` đổi trên nhánh `main`. Bật một lần: repo → **Settings → Pages → Source: GitHub Actions**. Địa chỉ app: `https://tuyenspt.github.io/gdnn-thu-thap-tin/`.

GitHub Pages miễn phí chỉ dùng cho repo **công khai** (repo riêng tư cần gói GitHub Pro). Mã trong repo không chứa khóa hay token nào: mọi khóa nằm ở Script Properties, địa chỉ API và token nằm trên điện thoại của người dùng.

### Bước 3. Cài lên điện thoại

Mở app trên máy tính hoặc điện thoại → **Cài đặt** → dán URL ứng dụng web và token → **Lưu và kiểm tra**. Bấm **Tạo link cài cho máy khác**: link này chứa sẵn cấu hình, gửi cho điện thoại (Zalo, email cho chính mình) để không phải gõ lại. Link có token nên chỉ gửi cho người được phép.

**Android (Chrome):** mở link → menu **⋮** → **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**) → **Cài đặt**. Hoặc vào tab Cài đặt của app, bấm **Cài app Tin GDNN**. Sau khi cài, trong Facebook/TikTok bấm **Chia sẻ → Tin GDNN** để gửi link thẳng vào app.

**iPhone/iPad (Safari, iOS 16.4 trở lên):** mở link bằng **Safari** → nút **Chia sẻ** (ô vuông mũi tên lên) → **Thêm vào MH chính** → bật *Mở dưới dạng ứng dụng web* nếu có → **Thêm**. Trên iPhone không có mục chia sẻ vào app; dùng nút **Dán** ở tab Gửi link.

**Thông báo đẩy (cả hai loại máy):** cài app miễn phí **ntfy** ([Google Play](https://play.google.com/store/apps/details?id=io.heckel.ntfy), [App Store](https://apps.apple.com/app/ntfy/id1625396347)) → **+ / Subscribe to topic** → nhập đúng `NTFY_TOPIC`, máy chủ `ntfy.sh`. Trong Apps Script chạy `thuThongBao` để thử. Sau mỗi lần thu thập, tin mới có *Mức độ* **Cao** sẽ được báo (đổi bằng `NTFY_LEVELS`, ví dụ `Cao,Trung bình`); quá 5 tin một lần thì gộp thành một thông báo. Lần đầu bật không báo lại tin cũ. Ai biết tên kênh ntfy đều đọc được thông báo (chỉ là tiêu đề, tóm tắt tin báo chí công khai), vì vậy đặt tên khó đoán.

### API

- `GET …/exec?loai=tin&so=300&token=…` tin mới nhất (lọc thêm `chu_de`, `muc_do`, `loai_tin`, `tu_khoa`)
- `GET …/exec?loai=nguon&token=…` danh sách nguồn và điểm
- `GET …/exec?loai=tong_quan&token=…` số liệu màn hình Theo dõi
- `GET …/exec?loai=kiem_tra` kiểm tra kết nối (không cần token)
- `POST …/exec` thân JSON dạng `text/plain`: `{"token":"…","hanh_dong":"gui_link","url":"…","ghi_chu":"…"}` hoặc `{"token":"…","hanh_dong":"duyet","ma_tin":"T0012","trang_thai":"Đã duyệt"}` (hoặc `Loại bỏ`)

Looker Studio có thể nối thẳng vào Google Sheet để làm dashboard.

### Muốn có bản cài đặt từ cửa hàng?

- **Android (file APK / Google Play):** có thể đóng gói chính app này thành APK bằng Bubblewrap (Trusted Web Activity). Cài APK trực tiếp không tốn phí; đưa lên Google Play cần tài khoản nhà phát triển 25 USD (trả một lần).
- **iPhone (App Store / TestFlight):** cần tài khoản Apple Developer 99 USD/năm và đóng gói bằng Capacitor hoặc Expo trên máy Mac/dịch vụ build. Apple thường từ chối app chỉ bọc một trang web, nên với nhu cầu nội bộ bản cài từ Safari là đủ.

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
| `src/Api.gs` | API cho app: đọc tin, nguồn, tổng quan; gửi link; duyệt tin |
| `src/Notify.gs` | Thông báo đẩy qua ntfy |
| `app/` | App điện thoại (PWA): `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest` |

## Giới hạn cần biết

- **Facebook, TikTok**: Serper chỉ thấy nội dung công khai mà Google Search đã lập chỉ mục, thường chậm vài giờ đến vài ngày và không đầy đủ. Không đọc được nhóm kín. Muốn đầy đủ hơn cần dịch vụ social listening hoặc API chính thức của Meta.
- **Google News**: link bài là link chuyển hướng của Google News (bấm vẫn mở đúng bài).
- **Thư viện Pháp luật, LuatVietnam**: không cào trực tiếp (dòng có ghi chú "Không cào"), chỉ lấy tiêu đề qua Google News.
- **Hạn mức Apps Script** (tài khoản Gmail thường): mỗi lần chạy tối đa 6 phút, tổng 90 phút/ngày, 20.000 lượt gọi URL/ngày. Hệ thống tự dừng ở 4,5 phút và để phần còn lại cho lần sau.
- **Chi phí Gemini**: khoảng 4 lượt phân loại mỗi giờ + vài lượt cho MXH mỗi ngày, không dùng Google Search grounding.
- **Chi phí Serper**: 8 lượt/giờ = 192 lượt/ngày (≈ 5.800 lượt/tháng), trần cứng `SERPER_MAX_PER_DAY` = 200 trong `Config.gs`. 2.500 lượt miễn phí dùng được khoảng 13 ngày; sau đó gói 50 USD / 50.000 lượt (hạn 6 tháng) đủ cho khoảng 6 tháng. Giảm `SOCIAL_QUERIES_PER_RUN` nếu muốn tiết kiệm.
- **Độ trễ**: Google thường lập chỉ mục bài Facebook/TikTok sau vài giờ đến vài ngày, nên chạy mỗi giờ giúp bắt bài sớm hơn nhưng không phải tức thì.
