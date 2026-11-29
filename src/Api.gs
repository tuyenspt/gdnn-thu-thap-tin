/**
 * API chỉ đọc cho app di động / dashboard (triển khai dạng Ứng dụng web).
 * GET ?loai=tin&so=50&chu_de=...&tu_khoa=...&token=...
 * GET ?loai=nguon&token=...
 * Nếu Script Properties có API_TOKEN thì bắt buộc truyền đúng token.
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var need = getProp_('API_TOKEN', '');
  if (need && p.token !== need) return json_({ loi: 'Sai hoặc thiếu token' });

  if (p.loai === 'nguon') {
    var s = openTable_(CFG.TAB_NGUON);
    var keep = ['STT', 'Tên nguồn', 'Nhóm nguồn', 'Loại nguồn', 'Địa chỉ (URL)', 'Trạng thái nguồn', 'Điểm tổng', 'Tin 30 ngày', 'Nguồn phát hiện', 'Ngày thêm'];
    return json_({ nguon: s.rows.filter(function (r) { return s.get(r, 'Tên nguồn'); }).map(function (r) { return pick_(s, r, keep); }) });
  }

  var t = openTable_(CFG.TAB_TIN);
  var limit = Math.min(500, Number(p.so) || 50);
  var topic = p.chu_de || '', q = normalize_(p.tu_khoa || ''), level = p.muc_do || '';
  var out = [];
  for (var i = t.rows.length - 1; i >= 0 && out.length < limit; i--) {
    var r = t.rows[i];
    var review = String(t.get(r, 'Trạng thái kiểm duyệt'));
    if (!t.get(r, 'Tiêu đề') || review === 'Loại bỏ' || review === 'Ví dụ mẫu') continue;
    if (topic && t.get(r, 'Chủ đề') !== topic) continue;
    if (level && t.get(r, 'Mức độ') !== level) continue;
    if (q && normalize_(t.get(r, 'Tiêu đề') + ' ' + t.get(r, 'Tóm tắt')).indexOf(q) === -1) continue;
    out.push(pick_(t, r, ['Mã tin', 'Ngày đăng', 'Ngày thu thập', 'Tiêu đề', 'Nguồn', 'Link bài gốc', 'Chủ đề', 'Loại tin',
      'Địa phương', 'Cơ sở được nêu tên', 'Số hiệu văn bản', 'Ngày hiệu lực', 'Tóm tắt', 'Mức độ', 'Trạng thái kiểm duyệt', 'Kênh thu thập']));
  }
  return json_({ cap_nhat: fmtDate_(new Date()), so_tin: out.length, tin: out });
}

function pick_(t, r, names) {
  var o = {};
  names.forEach(function (n) {
    var v = t.get(r, n);
    o[n] = v instanceof Date ? fmtDate_(v) : v;
  });
  return o;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
