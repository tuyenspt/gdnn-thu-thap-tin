/**
 * Tác vụ hằng ngày: nhờ Gemini (Google Search) tìm bài/video và fanpage/tài khoản Facebook, TikTok công khai.
 * Chỉ ghi bài có URL khớp với kết quả tìm kiếm thật (chống Gemini tự bịa link).
 */
function timMangXaHoi() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var notes = [];
  try {
    var ctx = loadContext_();
    var queries = CFG.SOCIAL_TOPICS.map(function (t) { return { topic: t, srcIdx: -1 }; });

    // Theo dõi thêm các trang/tài khoản đã được duyệt (tối đa 10 mỗi ngày, ưu tiên trang lâu chưa xem)
    var tracked = [];
    ctx.src.rows.forEach(function (r, i) {
      var key = ctx.src.get(r, 'Khóa nguồn');
      var st = String(ctx.src.get(r, 'Trạng thái nguồn'));
      if (isSocialKey_(key) && key.indexOf('/') > 0 && (st === CFG.STATUS.ACTIVE || st === CFG.STATUS.TRIAL)) {
        tracked.push({ i: i, last: parseDate_(ctx.src.get(r, 'Lần lấy cuối')) || new Date(0) });
      }
    });
    tracked.sort(function (a, b) { return a.last - b.last; });
    tracked.slice(0, 10).forEach(function (t) {
      var r = ctx.src.rows[t.i];
      queries.push({
        topic: 'các bài đăng mới của trang/tài khoản "' + ctx.src.get(r, 'Tên nguồn') + '" (' + ctx.src.get(r, 'Địa chỉ (URL)') +
          ') liên quan giáo dục nghề nghiệp, giáo dục thường xuyên, trung cấp, hệ 9+',
        srcIdx: t.i
      });
    });

    var rows = [];
    for (var q = 0; q < queries.length; q++) {
      if (timeLeft_(start) < 45000) { notes.push('Hết giờ, còn ' + (queries.length - q) + ' truy vấn'); break; }
      var res;
      try { res = geminiFindSocial_(queries[q].topic); } catch (e) { stats.errors++; notes.push(e.message.slice(0, 150)); continue; }
      stats.sources++;
      if (queries[q].srcIdx >= 0) ctx.src.set(ctx.src.rows[queries[q].srcIdx], 'Lần lấy cuối', fmtDate_(new Date()));

      var groundedLinks = {}, groundedAccounts = {};
      res.groundedUrls.forEach(function (u) { groundedLinks[linkKey_(u)] = 1; groundedAccounts[sourceKeyOf_(u)] = 1; });

      // Fanpage / tài khoản mới
      res.accounts.forEach(function (a) {
        var url = String(a.url || '').trim();
        var key = sourceKeyOf_(url);
        if (!isSocialKey_(key) || key.indexOf('/') < 0) return;
        if (/facebook\.com\/groups\//.test(key)) return; // không theo dõi nhóm
        if (!groundedAccounts[key]) return;               // chỉ nhận tài khoản có trong kết quả tìm kiếm
        var kind = key.indexOf('tiktok') === 0 ? 'TikTok' : (key.indexOf('youtube') === 0 ? 'YouTube' : 'Facebook');
        if (addProposedSource_(ctx, key, a.ten, 'Gemini', kind, url, (a.loai ? a.loai + ': ' : '') + (a.ly_do || ''))) {
          stats.newSources++;
        }
      });

      // Bài đăng / video
      res.posts.forEach(function (p) {
        stats.scanned++;
        var url = String(p.url || '').trim();
        var key = sourceKeyOf_(url);
        if (!/^https?:\/\//.test(url) || !isSocialKey_(key)) return;
        var accKey = sourceKeyOf_(p.tai_khoan_url || '') || key;
        var verified = groundedLinks[linkKey_(url)] || (accKey.indexOf('/') > 0 && groundedAccounts[accKey]);
        if (!verified) return;
        if (ctx.links[linkKey_(url)]) return;
        var d = parseDate_(p.ngay_dang);
        if (d && daysBetween_(d, new Date()) > 10) return;
        var it = {
          title: p.tieu_de || (p.tom_tat || '').slice(0, 120), link: url, date: d,
          sourceKey: accKey, sourceName: p.tai_khoan || accKey, channel: 'Gemini + Google Search (' + (p.nen_tang || '') + ')',
          ai: {
            lien_quan: 0.7, chu_de: p.chu_de || '', loai_tin: p.loai_tin || 'Tin chung, sự kiện',
            muc_do: p.loai_tin === 'Vi phạm được phản ánh' ? 'Trung bình' : 'Thấp',
            dia_phuong: p.dia_phuong || '', co_so: p.co_so || '', tom_tat: p.tom_tat || ''
          }
        };
        if (!it.title || ctx.titles[titleKey_(it.title)]) return;
        rows.push(newsRow_(ctx, it, CFG.REVIEW_SOCIAL, 'Mạng xã hội, cần kiểm chứng'));
        var si = ctx.byKey[accKey];
        if (si !== undefined) {
          var sr = ctx.src.rows[si];
          ctx.src.set(sr, 'Số tin quét', (Number(ctx.src.get(sr, 'Số tin quét')) || 0) + 1);
          ctx.src.set(sr, 'Số tin liên quan', (Number(ctx.src.get(sr, 'Số tin liên quan')) || 0) + 1);
        }
      });
    }

    appendObjects_(ctx.news, rows);
    stats.written = rows.length;
    saveContext_(ctx);
  } catch (e) {
    stats.errors++; notes.push('LỖI: ' + e.message); console.error(e.stack || e);
  } finally {
    try { logRun_('Tìm Facebook/TikTok (Gemini)', stats, start, notes.join('; ').slice(0, 500)); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}
