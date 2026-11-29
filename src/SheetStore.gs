/** Đọc/ghi các tab theo tên cột, không phụ thuộc vị trí cột. */

function ss_() {
  var id = getProp_('SPREADSHEET_ID', '');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();
}

/** Tìm dòng tiêu đề: dòng đầu tiên (trong 5 dòng đầu) chứa một trong các tên cột mốc. */
function findHeaderRow_(sheet, markers) {
  var n = Math.min(5, Math.max(1, sheet.getLastRow()));
  var w = Math.max(1, sheet.getLastColumn());
  var vals = sheet.getRange(1, 1, n, w).getValues();
  for (var r = 0; r < vals.length; r++) {
    for (var c = 0; c < vals[r].length; c++) {
      if (markers.indexOf(String(vals[r][c]).trim()) !== -1) return r + 1;
    }
  }
  return 1;
}

var HEADER_MARKERS = {
  'Tin tức': ['Mã tin', 'Tiêu đề'],
  'Nguồn tin': ['Tên nguồn', 'STT'],
  'Nhật ký nguồn': ['Khóa nguồn'],
  'Nhật ký chạy': ['Tác vụ']
};

/** Mở một bảng: trả về đối tượng có headers, rows (mảng giá trị), và hàm tiện ích. */
function openTable_(tabName) {
  var sheet = ss_().getSheetByName(tabName);
  if (!sheet) throw new Error('Không thấy tab "' + tabName + '". Hãy chạy caiDat() trước.');
  var hr = findHeaderRow_(sheet, HEADER_MARKERS[tabName] || []);
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(hr, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var lastRow = sheet.getLastRow();
  var rows = lastRow > hr ? sheet.getRange(hr + 1, 1, lastRow - hr, lastCol).getValues() : [];
  var t = {
    sheet: sheet, headerRow: hr, headers: headers, rows: rows,
    col: function (name) { return headers.indexOf(name); }, // 0-based, -1 nếu không có
    get: function (row, name) { var i = headers.indexOf(name); return i < 0 ? '' : row[i]; },
    set: function (row, name, v) { var i = headers.indexOf(name); if (i >= 0) row[i] = v; },
    blank: function () { return headers.map(function () { return ''; }); }
  };
  return t;
}

/** Thêm các cột còn thiếu vào cuối dòng tiêu đề. Trả về số cột đã thêm. */
function ensureColumns_(tabName, names) {
  var sheet = ss_().getSheetByName(tabName);
  var hr = findHeaderRow_(sheet, HEADER_MARKERS[tabName] || []);
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(hr, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var missing = names.filter(function (n) { return headers.indexOf(n) === -1; });
  if (!missing.length) return 0;
  // Bỏ qua các cột trống ở cuối
  var used = headers.length;
  while (used > 0 && headers[used - 1] === '') used--;
  if (sheet.getMaxColumns() < used + missing.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), used + missing.length - sheet.getMaxColumns());
  }
  sheet.getRange(hr, used + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  return missing.length;
}

/** Ghi thêm các dòng (mảng object {tên cột: giá trị}) vào cuối bảng. */
function appendObjects_(t, objs) {
  if (!objs.length) return;
  var data = objs.map(function (o) {
    var row = t.blank();
    Object.keys(o).forEach(function (k) { t.set(row, k, o[k]); });
    return row;
  });
  var start = Math.max(t.sheet.getLastRow(), t.headerRow) + 1;
  t.sheet.getRange(start, 1, data.length, t.headers.length).setValues(data);
  Array.prototype.push.apply(t.rows, data);
}

/** Ghi lại một số cột của toàn bộ bảng (chỉ các cột được nêu, để không đè lên cột người dùng đang sửa). */
function writeColumns_(t, names) {
  if (!t.rows.length) return;
  names.forEach(function (name) {
    var c = t.col(name);
    if (c < 0) return;
    var vals = t.rows.map(function (r) { return [r[c]]; });
    t.sheet.getRange(t.headerRow + 1, c + 1, vals.length, 1).setValues(vals);
  });
}

/** Ghi nhật ký. */
function logRows_(tabName, rows) {
  if (!rows.length) return;
  var sheet = ss_().getSheetByName(tabName);
  if (!sheet) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/**
 * Ghi một dòng "Đang chạy" ngay khi tác vụ bắt đầu, trả về số dòng để logRun_ cập nhật khi xong.
 * Nếu Google dừng tác vụ vì quá 6 phút, dòng này vẫn còn nên nhìn Nhật ký chạy là thấy.
 */
function logRunStart_(task) {
  var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
  if (!sheet) return 0;
  var row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, LOG_RUN_COLS.length).setValues([[
    fmtDate_(new Date()), task, '', '', '', '', '', '', RUN_PENDING_NOTE
  ]]);
  return row;
}
/**
 * Ghi bước đang làm vào dòng "Đang chạy" của Nhật ký chạy (và console). Nếu lần chạy bị dừng ở 6 phút,
 * ô Ghi chú cho biết nó kẹt ở bước nào.
 */
var RUN_PROGRESS_ = { row: 0, start: 0 };
function progress_(msg) {
  var sec = RUN_PROGRESS_.start ? Math.round((Date.now() - RUN_PROGRESS_.start) / 1000) : 0;
  console.log('[' + sec + 's] ' + msg);
  if (!RUN_PROGRESS_.row) return;
  try {
    var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
    sheet.getRange(RUN_PROGRESS_.row, LOG_RUN_COLS.length).setValue('Đang chạy (' + sec + 's): ' + msg + ' — nếu không đổi nữa là đã bị Google dừng ở 6 phút');
    SpreadsheetApp.flush();
  } catch (e) { console.error(e); }
}

var RUN_PENDING_NOTE = 'Đang chạy... (nếu dòng này không đổi nữa thì lần chạy đã bị Google dừng vì quá 6 phút)';

function logRun_(task, stats, start, note, row) {
  var vals = [[
    fmtDate_(new Date(start)), task, stats.sources || 0, stats.scanned || 0, stats.written || 0,
    stats.newSources || 0, stats.errors || 0, Math.round((Date.now() - start) / 1000), note || ''
  ]];
  var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
  if (row && sheet && String(sheet.getRange(row, 2).getValue()) === task) {
    sheet.getRange(row, 1, 1, LOG_RUN_COLS.length).setValues(vals);
  } else {
    logRows_(CFG.TAB_NK_CHAY, vals);
  }
}

/** Ghi lại lần bị bỏ qua (đang có tác vụ khác giữ khóa), để không còn lần chạy "mất tích". */
function logSkip_(task) {
  try {
    logRows_(CFG.TAB_NK_CHAY, [[fmtDate_(new Date()), task, 0, 0, 0, 0, 0, 0, 'Bỏ qua: đang có tác vụ khác chạy, lần sau chạy tiếp']]);
  } catch (e) { console.error(e); }
}

function logSource_(buf, key, name, event, oldS, newS, score, reason) {
  buf.push([fmtDate_(new Date()), key, name, event, oldS || '', newS || '', score === undefined ? '' : score, reason || '']);
}
