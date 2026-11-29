/**
 * Thông báo đẩy lên điện thoại qua ntfy.sh (miễn phí, có app Android và iOS).
 * Cách bật: Script Properties thêm NTFY_TOPIC = một chuỗi khó đoán (ví dụ gdnn-7f3k9q2m).
 * Trên điện thoại cài app "ntfy" rồi đăng ký (Subscribe) đúng chuỗi đó.
 * Tùy chọn: NTFY_LEVELS = "Cao,Trung bình" (mặc định chỉ "Cao"); NTFY_SERVER (mặc định https://ntfy.sh);
 * APP_URL = địa chỉ app, để bấm thông báo thì mở app.
 */
var NTFY_MAX_PER_RUN = 5;

/** Gửi thông báo cho các tin mới (theo Mã tin) đạt mức độ cần báo. Gọi ở cuối mỗi lần thu thập. */
function thongBaoTinMoi_() {
  var topic = getProp_('NTFY_TOPIC', '');
  if (!topic) return 0;
  var levels = getProp_('NTFY_LEVELS', 'Cao').split(',').map(function (s) { return s.trim(); });
  var t = openTable_(CFG.TAB_TIN);
  var last = Number(getProp_('NTFY_LAST_ID', '0'));
  var maxId = last, picks = [];
  t.rows.forEach(function (r) {
    var m = String(t.get(r, 'Mã tin')).match(/(\d+)/);
    if (!m) return;
    var n = +m[1];
    if (n <= last) return;
    if (n > maxId) maxId = n;
    if (levels.indexOf(String(t.get(r, 'Mức độ'))) === -1) return;
    if (String(t.get(r, 'Trạng thái kiểm duyệt')) === 'Loại bỏ') return;
    picks.push(r);
  });
  // Lần đầu bật: không dồn thông báo cho toàn bộ tin cũ
  if (!last) { props_().setProperty('NTFY_LAST_ID', String(maxId)); return 0; }
  props_().setProperty('NTFY_LAST_ID', String(maxId));
  if (!picks.length) return 0;

  var sent = 0;
  if (picks.length > NTFY_MAX_PER_RUN) {
    ntfySend_(topic, picks.length + ' tin mới cần chú ý',
      picks.slice(0, 8).map(function (r) { return '• ' + t.get(r, 'Tiêu đề'); }).join('\n'), getProp_('APP_URL', ''), 'high');
    return 1;
  }
  picks.forEach(function (r) {
    var title = (t.get(r, 'Loại tin') || 'Tin mới') + (t.get(r, 'Địa phương') ? ' · ' + t.get(r, 'Địa phương') : '');
    var msg = t.get(r, 'Tiêu đề') + (t.get(r, 'Tóm tắt') ? '\n' + String(t.get(r, 'Tóm tắt')).slice(0, 200) : '');
    if (ntfySend_(topic, title, msg, t.get(r, 'Link bài gốc'), t.get(r, 'Mức độ') === 'Cao' ? 'high' : 'default')) sent++;
  });
  return sent;
}

function ntfySend_(topic, title, message, clickUrl, priority) {
  var server = getProp_('NTFY_SERVER', 'https://ntfy.sh').replace(/\/+$/, '');
  var payload = { topic: topic, title: String(title).slice(0, 200), message: String(message).slice(0, 1000),
    priority: priority === 'high' ? 4 : 3, tags: ['newspaper'] };
  if (clickUrl) payload.click = String(clickUrl);
  var appUrl = getProp_('APP_URL', '');
  if (appUrl) payload.actions = [{ action: 'view', label: 'Mở app', url: appUrl }];
  try {
    var r = UrlFetchApp.fetch(server, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) { console.error('ntfy ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200)); return false; }
    return true;
  } catch (e) { console.error('ntfy: ' + e.message); return false; }
}

/** Chạy tay từ trình soạn thảo để thử thông báo. */
function thuThongBao() {
  var topic = getProp_('NTFY_TOPIC', '');
  if (!topic) throw new Error('Chưa đặt NTFY_TOPIC trong Script Properties.');
  var ok = ntfySend_(topic, 'Thử thông báo GDNN', 'Nếu bạn thấy tin này trên điện thoại là thông báo đã hoạt động.', getProp_('APP_URL', ''), 'default');
  toast_(ok ? 'Đã gửi thông báo thử tới chủ đề ntfy.' : 'Gửi thất bại, xem nhật ký thực thi.');
}
