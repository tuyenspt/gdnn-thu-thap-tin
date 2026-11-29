/** Cài đặt lần đầu, menu và lịch chạy. */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Thu thập tin')
    .addItem('1. Cài đặt lần đầu', 'caiDat')
    .addItem('2. Bật lịch chạy tự động', 'batLichChay')
    .addSeparator()
    .addItem('Chạy thu thập tin ngay', 'chayThuThap')
    .addItem('Tìm Facebook/TikTok ngay (Serper)', 'timMangXaHoi')
    .addItem('Chấm điểm nguồn ngay', 'chamDiemNguon')
    .addItem('Kiểm tra kết nối Gemini', 'kiemTraGemini')
    .addItem('Kiểm tra kết nối Serper', 'kiemTraSerper')
    .addItem('Thử thông báo điện thoại (ntfy)', 'thuThongBao')
    .addSeparator()
    .addItem('Tắt lịch chạy', 'tatLichChay')
    .addToUi();
}

/** Thêm cột, tab nhật ký, danh mục trạng thái mới và điền khóa nguồn cho 32 nguồn ban đầu. Chạy lại nhiều lần vẫn an toàn. */
function caiDat() {
  var ss = ss_();
  ensureColumns_(CFG.TAB_NGUON, SOURCE_EXTRA_COLS);
  ensureColumns_(CFG.TAB_TIN, NEWS_EXTRA_COLS);

  [[CFG.TAB_NK_NGUON, LOG_SOURCE_COLS], [CFG.TAB_NK_CHAY, LOG_RUN_COLS]].forEach(function (p) {
    var sh = ss.getSheetByName(p[0]);
    if (!sh) {
      sh = ss.insertSheet(p[0]);
      sh.getRange(1, 1, 1, p[1].length).setValues([p[1]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  // Danh mục: bổ sung trạng thái nguồn
  var dm = ss.getSheetByName(CFG.TAB_DANHMUC);
  var dmHeaders = dm.getRange(1, 1, 1, dm.getLastColumn()).getValues()[0];
  var fc = dmHeaders.indexOf('Trạng thái nguồn') + 1;
  var allStatus = [CFG.STATUS.PROPOSED, CFG.STATUS.TRIAL, CFG.STATUS.ACTIVE, CFG.STATUS.DOWNGRADED,
    CFG.STATUS.PAUSED, CFG.STATUS.VERIFY, CFG.STATUS.BLOCKED];
  if (fc > 0) {
    dm.getRange(2, fc, 20, 1).clearContent();
    dm.getRange(2, fc, allStatus.length, 1).setValues(allStatus.map(function (x) { return [x]; }));
  }

  // Nguồn tin: điền khóa nguồn, nguồn phát hiện, ngày thêm; kiểm tra dữ liệu
  var t = openTable_(CFG.TAB_NGUON);
  var today = fmtDate_(new Date());
  t.rows.forEach(function (r) {
    if (!t.get(r, 'Tên nguồn')) return;
    if (!t.get(r, 'Khóa nguồn')) t.set(r, 'Khóa nguồn', sourceKeyOf_(t.get(r, 'Địa chỉ (URL)')));
    if (!t.get(r, 'Nguồn phát hiện')) t.set(r, 'Nguồn phát hiện', 'Danh sách gốc');
    if (!t.get(r, 'Ngày thêm')) t.set(r, 'Ngày thêm', today);
    if (t.get(r, 'Lỗi liên tiếp') === '') t.set(r, 'Lỗi liên tiếp', 0);
  });
  writeColumns_(t, ['Khóa nguồn', 'Nguồn phát hiện', 'Ngày thêm', 'Lỗi liên tiếp']);

  var n = Math.max(t.rows.length, 1) + 500;
  var stCol = t.col('Trạng thái nguồn') + 1;
  if (stCol > 0 && fc > 0) {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(dm.getRange(2, fc, 20, 1), true).setAllowInvalid(true).build();
    t.sheet.getRange(t.headerRow + 1, stCol, n, 1).setDataValidation(rule);
  }
  var lockCol = t.col('Khóa trạng thái') + 1;
  if (lockCol > 0) {
    // Dùng danh sách chọn "Có" thay cho ô đánh dấu: ô đánh dấu trống vẫn bị Sheets tính là có dữ liệu
    var lockRule = SpreadsheetApp.newDataValidation().requireValueInList(['Có'], true).setAllowInvalid(true).build();
    t.sheet.getRange(t.headerRow + 1, lockCol, n, 1).setDataValidation(lockRule);
    // Google News và các nguồn chỉ dùng qua hợp đồng/nhà cung cấp: khóa trạng thái để không bị chấm tự động
    t.rows.forEach(function (r, i) {
      var type = String(t.get(r, 'Loại nguồn'));
      if (['Công cụ tìm kiếm', 'Nhà cung cấp dữ liệu', 'Người dùng gửi', 'Trang tổng hợp thương mại'].indexOf(type) !== -1) {
        t.sheet.getRange(t.headerRow + 1 + i, lockCol).setValue('Có');
      }
    });
  }

  toast_('Đã cài đặt xong. Tiếp theo: dán GEMINI_API_KEY vào Script Properties rồi chọn "Bật lịch chạy tự động".');
}

/** Tạo lịch: thu thập báo chí mỗi giờ, MXH mỗi giờ, chấm điểm 23h. */
function batLichChay() {
  tatLichChay();
  ScriptApp.newTrigger('chayThuThap').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('timMangXaHoi').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('chamDiemNguon').timeBased().atHour(23).everyDays(1).inTimezone(CFG.TZ).create();
  toast_('Đã bật lịch: thu thập báo chí mỗi giờ, tìm Facebook/TikTok mỗi giờ, chấm điểm nguồn 23h.');
}

function tatLichChay() {
  var names = ['chayThuThap', 'timMangXaHoi', 'chamDiemNguon'];
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (names.indexOf(tr.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(tr);
  });
}

function kiemTraGemini() {
  var r = geminiCall_({ contents: [{ role: 'user', parts: [{ text: 'Trả lời đúng một từ: OK' }] }] });
  toast_('Gemini trả lời: ' + geminiText_(r).trim().slice(0, 50));
}

/** Gọi thử một truy vấn Serper (tốn 1 lượt) và báo số kết quả. */
function kiemTraSerper() {
  var r = serperSearchMany_(['site:facebook.com giáo dục nghề nghiệp'])[0];
  if (!r.ok) throw new Error(r.error);
  toast_('Serper OK: ' + r.items.length + ' kết quả. Ví dụ: ' + (r.items[0] ? r.items[0].link : '(không có)'));
}

function toast_(msg) {
  console.log(msg);
  try { SpreadsheetApp.getActive().toast(msg, 'Thu thập tin', 8); } catch (e) { /* chạy theo lịch: không có giao diện */ }
}
