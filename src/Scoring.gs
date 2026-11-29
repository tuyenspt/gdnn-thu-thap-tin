/**
 * Tác vụ hằng ngày: chấm điểm nguồn 0–100 và tự đổi trạng thái.
 * Tin cậy 30 + Liên quan 25 + Được duyệt 20 + Độ sớm 15 + Hoạt động 10.
 */
function chamDiemNguon() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var changes = 0;
  try {
    var ctx = loadContext_();
    var agg = aggregateNews_(ctx.news);
    var now = new Date();
    var s = ctx.src;

    s.rows.forEach(function (r) {
      var key = s.get(r, 'Khóa nguồn');
      if (!key) return;
      stats.sources++;
      var name = s.get(r, 'Tên nguồn');
      var a = agg[key] || { n30: 0, relSum: 0, relN: 0, ok: 0, bad: 0, lagSum: 0, lagN: 0 };

      var trust = trustScore_(key, s.get(r, 'Nhóm nguồn'), s.get(r, 'Nguồn phát hiện'));
      var scanned = Number(s.get(r, 'Số tin quét')) || 0;
      var rel = Number(s.get(r, 'Số tin liên quan')) || 0;
      var ratio = (rel + 1) / (scanned + 2);                      // làm trơn: nguồn mới bắt đầu ở 0,5
      var relevance = 25 * Math.min(1, ratio / 0.3);              // 30% tin liên quan là đủ điểm
      var approved = (a.ok + a.bad) >= 3 ? 20 * a.ok / (a.ok + a.bad)
        : 20 * (a.relN ? a.relSum / a.relN : 0.5);                // chưa có người duyệt: dùng điểm liên quan của Gemini
      var lag = a.lagN ? a.lagSum / a.lagN : null;
      var early = lag === null ? 7 : lag <= 3 ? 15 : lag <= 12 ? 11 : lag <= 24 ? 8 : lag <= 48 ? 5 : 2;
      var activity = Math.min(10, a.n30 * 10 / 8);                // 8 tin liên quan/30 ngày là đủ điểm
      var total = Math.round(trust + relevance + approved + early + activity);

      s.set(r, 'Tin cậy (30)', Math.round(trust));
      s.set(r, 'Liên quan (25)', Math.round(relevance));
      s.set(r, 'Được duyệt (20)', Math.round(approved));
      s.set(r, 'Độ sớm (15)', Math.round(early));
      s.set(r, 'Hoạt động (10)', Math.round(activity));
      s.set(r, 'Điểm tổng', total);
      s.set(r, 'Tin 30 ngày', a.n30);
      // Suy giảm dần để điểm phản ánh hoạt động gần đây
      s.set(r, 'Số tin quét', round1_(scanned * 0.95));
      s.set(r, 'Số tin liên quan', round1_(rel * 0.95));

      var next = nextStatus_(s, r, key, name, total, a.n30, now);
      if (next) {
        var old = String(s.get(r, 'Trạng thái nguồn'));
        s.set(r, 'Trạng thái nguồn', next.status);
        s.set(r, 'Ngày đổi trạng thái', fmtDate_(now));
        s.set(r, 'Lý do trạng thái', next.reason);
        logSource_(ctx.srcLog, key, name, 'Đổi trạng thái', old, next.status, total, next.reason);
        changes++;
      }
    });
    saveContext_(ctx);
  } catch (e) {
    stats.errors++; console.error(e.stack || e);
  } finally {
    try { logRun_('Chấm điểm nguồn', stats, start, changes + ' nguồn đổi trạng thái'); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

function trustScore_(key, group, origin) {
  var d = key.split('/')[0];
  if (/\.gov\.vn$/.test(d) || /(^|\.)(chinhphu\.vn|quochoi\.vn|vbpl\.vn)$/.test(d)) return 30;
  if (isSocialKey_(key)) return origin === 'Danh sách gốc' ? 18 : 10;
  if (origin === 'Danh sách gốc') return 24;              // báo trong danh sách ban đầu
  if (/\.edu\.vn$/.test(d)) return 20;
  if (/\.(org|com|net)\.vn$|\.vn$/.test(d)) return 15;
  return 8;
}

/** Gom số liệu từ tab Tin tức theo Khóa nguồn (30 ngày gần nhất). */
function aggregateNews_(news) {
  var now = new Date(), out = {};
  news.rows.forEach(function (r) {
    var key = news.get(r, 'Khóa nguồn');
    if (!key) return;
    var got = parseDate_(news.get(r, 'Ngày thu thập'));
    if (!got || daysBetween_(got, now) > 30) return;
    var a = out[key] || (out[key] = { n30: 0, relSum: 0, relN: 0, ok: 0, bad: 0, lagSum: 0, lagN: 0 });
    var review = String(news.get(r, 'Trạng thái kiểm duyệt'));
    if (review === 'Loại bỏ') { a.bad++; return; }
    if (review === 'Ví dụ mẫu') return;
    a.n30++;
    if (review === 'Đã duyệt' || review === 'Đã có kết luận') a.ok++;
    var rel = news.get(r, 'Điểm liên quan');
    if (rel !== '' && !isNaN(Number(rel))) { a.relSum += Number(rel); a.relN++; }
    var pub = parseDate_(news.get(r, 'Ngày đăng'));
    if (pub) { var h = Math.max(0, daysBetween_(pub, got) * 24); a.lagSum += Math.min(h, 96); a.lagN++; }
  });
  return out;
}

function isLocked_(v) {
  return v === true || /^(có|co|x|true|khóa|khoa)$/i.test(String(v).trim());
}

/** Quy tắc đổi trạng thái. Trả về {status, reason} hoặc null nếu giữ nguyên. */
function nextStatus_(s, r, key, name, score, n30, now) {
  if (isLocked_(s.get(r, 'Khóa trạng thái'))) return null;
  var T = CFG.THRESHOLD, S = CFG.STATUS;
  var st = String(s.get(r, 'Trạng thái nguồn'));
  if (st === S.BLOCKED) return null;
  if (isSpam_(key, name)) return { status: S.BLOCKED, reason: 'Khớp mẫu nguồn rác' };

  var added = parseDate_(s.get(r, 'Ngày thêm')) || now;
  var age = daysBetween_(added, now);
  var inState = daysBetween_(parseDate_(s.get(r, 'Ngày đổi trạng thái')) || added, now); // số ngày ở trạng thái hiện tại

  switch (st) {
    case S.PROPOSED:
      if (score >= T.TRIAL && age >= T.TRIAL_DAYS) return { status: S.TRIAL, reason: 'Đạt ' + score + ' điểm sau ' + Math.floor(age) + ' ngày' };
      if (age >= T.PROPOSAL_EXPIRE_DAYS) return { status: S.PAUSED, reason: 'Quá ' + T.PROPOSAL_EXPIRE_DAYS + ' ngày chưa đạt ' + T.TRIAL + ' điểm' };
      return null;
    case S.TRIAL:
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      if (age >= T.OFFICIAL_DAYS && inState >= T.TRIAL_DAYS && score >= T.OFFICIAL) return { status: S.ACTIVE, reason: 'Đạt ' + score + ' điểm sau ' + Math.floor(age) + ' ngày' };
      if (age >= T.OFFICIAL_DAYS && score < T.DOWNGRADE) return { status: S.DOWNGRADED, reason: 'Hết thử nghiệm, điểm ' + score + ' < ' + T.DOWNGRADE };
      return null;
    case S.ACTIVE:
      if (age < T.OFFICIAL_DAYS && s.get(r, 'Nguồn phát hiện') === 'Danh sách gốc') return null; // cho nguồn gốc thời gian khởi động
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      if (score < T.DOWNGRADE) return { status: S.DOWNGRADED, reason: 'Điểm ' + score + ' < ' + T.DOWNGRADE };
      return null;
    case S.DOWNGRADED:
      if (score >= T.RECOVER) return { status: S.ACTIVE, reason: 'Phục hồi, điểm ' + score + ' ≥ ' + T.RECOVER };
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      return null;
    case S.PAUSED:
      if (n30 > 0 && score >= T.TRIAL) return { status: S.TRIAL, reason: 'Có tin mới, điểm ' + score + ' ≥ ' + T.TRIAL };
      return null;
    default:
      return null; // Cần xác minh và các trạng thái khác: để người dùng xử lý
  }
}
