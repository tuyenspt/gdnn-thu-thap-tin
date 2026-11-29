/**
 * Tác vụ mỗi giờ: tìm bài/video công khai trên Facebook, TikTok qua Serper.dev (kết quả Google Search thật),
 * xem bài mới của các fanpage/tài khoản đã theo dõi, và tự thêm fanpage/tài khoản mới làm "Nguồn đề xuất".
 * Mọi link đều lấy từ kết quả tìm kiếm, không có link do AI tạo ra.
 */
var SOCIAL_TASK = 'Tìm Facebook/TikTok (Serper)';

function timMangXaHoi() {
  var lock = LockService.getScriptLock();
  // Chạy cùng giờ với chayThuThap: chờ tối đa 3 phút để không bị bỏ lượt
  if (!lock.tryLock(180000)) { console.log('Đang có lần chạy khác quá lâu, bỏ qua.'); logSkip_(SOCIAL_TASK); return; }
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var notes = [];
  var logRow = 0;
  try { logRow = logRunStart_(SOCIAL_TASK); } catch (e) { console.error(e); }
  try {
    var ctx = loadContext_();
    var jobs = nextSocialJobs_(socialJobs_(ctx));
    stats.sources = jobs.length;

    var res = serperSearchMany_(jobs);
    var cands = [];
    jobs.forEach(function (j, k) {
      var r = res[k];
      if (!r.ok) { stats.errors++; notes.push(r.error.slice(0, 150)); return; }
      if (j.srcIdx >= 0) ctx.src.set(ctx.src.rows[j.srcIdx], 'Lần lấy cuối', fmtDate_(new Date()));
      r.items.forEach(function (o) {
        var it = socialItem_(ctx, o, j.platform);
        if (it) cands.push(it);
      });
    });
    stats.scanned = cands.length;
    processSocial_(ctx, cands, stats, start, notes);
    saveContext_(ctx);
    try { thongBaoTinMoi_(); } catch (e) { notes.push('Thông báo: ' + e.message.slice(0, 100)); }
  } catch (e) {
    stats.errors++; notes.push('LỖI: ' + e.message); console.error(e.stack || e);
  } finally {
    try { logRun_(SOCIAL_TASK, stats, start, notes.join('; ').slice(0, 500), logRow); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

/** Danh sách truy vấn: chủ đề x nền tảng, cộng các trang/tài khoản đã duyệt lâu chưa xem. */
function socialJobs_(ctx) {
  var jobs = [];
  CFG.SOCIAL_QUERIES.forEach(function (q) {
    CFG.SOCIAL_PLATFORMS.forEach(function (p) {
      jobs.push({ q: 'site:' + p + ' ' + q, endpoint: CFG.SERPER_ENDPOINT[p] || 'search', platform: p, srcIdx: -1 });
    });
  });
  var tracked = [];
  ctx.src.rows.forEach(function (r, i) {
    var key = String(ctx.src.get(r, 'Khóa nguồn'));
    var st = String(ctx.src.get(r, 'Trạng thái nguồn'));
    if (isSocialKey_(key) && key.indexOf('/') > 0 && !/^facebook\.com\/groups\//.test(key) &&
        (st === CFG.STATUS.ACTIVE || st === CFG.STATUS.TRIAL)) {
      tracked.push({ i: i, key: key, last: parseDate_(ctx.src.get(r, 'Lần lấy cuối')) || new Date(0) });
    }
  });
  tracked.sort(function (a, b) { return a.last - b.last; });
  tracked.slice(0, CFG.SOCIAL_TRACKED_MAX).forEach(function (t) {
    var p = t.key.split('/')[0];
    jobs.push({ q: 'site:' + t.key + ' trường nghề trung cấp tuyển sinh', endpoint: 'search', platform: p, srcIdx: t.i });
  });
  return jobs;
}

/** Lấy SOCIAL_QUERIES_PER_RUN truy vấn kế tiếp trong vòng xoay (vị trí lưu ở Script Properties). */
function nextSocialJobs_(all) {
  if (!all.length) return [];
  var n = Math.min(CFG.SOCIAL_QUERIES_PER_RUN, all.length);
  var cur = Number(getProp_('SOCIAL_CURSOR', 0)) % all.length;
  var out = [];
  for (var k = 0; k < n; k++) out.push(all[(cur + k) % all.length]);
  props_().setProperty('SOCIAL_CURSOR', String((cur + n) % all.length));
  return out;
}

/** Đổi một kết quả Serper thành tin ứng viên; bỏ kết quả không phải bài/video MXH. */
function socialItem_(ctx, o, platformDomain) {
  var url = String(o.link || '').trim();
  var gotoLink = isGoogleGoto_(url);
  // Link chuyển hướng của Google: không biết tài khoản, chỉ biết nền tảng (theo truy vấn) và tên kênh
  var key = gotoLink ? (platformDomain || '') : sourceKeyOf_(url);
  if (!/^https?:\/\//.test(url) || !isSocialKey_(key)) return null;
  var platform = key.indexOf('tiktok') === 0 ? 'TikTok' : (key.indexOf('youtube') === 0 ? 'YouTube' : 'Facebook');
  var title = cleanSocialTitle_(o.title);
  var snippet = String(o.snippet || '').trim();
  if (title.length < 15 && snippet) title = snippet.slice(0, 120);
  var known = ctx.byKey[key];
  var name = known !== undefined && key.indexOf('/') > 0 ? ctx.src.get(ctx.src.rows[known], 'Tên nguồn') : '';
  if (!name) name = o.channel || '';
  if (!name && key.indexOf('/') > 0) name = isSocialPostUrl_(url) ? key.split('/').slice(1).join('/') : title.slice(0, 80);
  return {
    title: title, summary: snippet, link: url, date: parseSerperDate_(o.date),
    sourceKey: key, sourceName: name || platform, platform: platform, viaGoogle: gotoLink,
    isPost: gotoLink || isSocialPostUrl_(url), channel: 'Serper (' + platform + ')'
  };
}

/** Link là bài/video cụ thể (không phải trang chủ của fanpage/tài khoản). */
function isSocialPostUrl_(url) {
  return /\/(posts|videos|reel|reels|watch|permalink|story\.php|photo|share\/[prv])\b|\/video\/\d+|[?&](story_fbid|v|fbid)=/i.test(url);
}

/** Lọc trùng, lọc từ khóa, phân loại (Gemini nếu có, không thì từ khóa), ghi tin, tự thêm fanpage/tài khoản. */
function processSocial_(ctx, cands, stats, start, notes) {
  var now = new Date(), seenL = {}, pool = [], accounts = {};
  cands.forEach(function (it) {
    var src = ctx.byKey[it.sourceKey];
    if (src !== undefined && String(ctx.src.get(ctx.src.rows[src], 'Trạng thái nguồn')) === CFG.STATUS.BLOCKED) return;
    if (isSpam_(it.sourceKey, it.sourceName + ' ' + it.title)) return;
    it.kw = keywordScore_(it.title + ' ' + it.summary);
    if (it.kw.score === 0) return;
    // Trang chủ fanpage/tài khoản liên quan: ứng viên nguồn mới
    if (it.sourceKey.indexOf('/') > 0) accounts[it.sourceKey] = accounts[it.sourceKey] || it;
    if (!it.isPost) return;
    if (it.date && daysBetween_(it.date, now) > CFG.SOCIAL_MAX_AGE_DAYS) return;
    // Link google.com/goto khác nhau ở tham số nên so trùng theo tiêu đề
    var lk = it.viaGoogle ? 'goto:' + titleKey_(it.title) : linkKey_(it.link);
    if ((!it.viaGoogle && ctx.links[lk]) || seenL[lk] || ctx.titles[titleKey_(it.title)]) return;
    seenL[lk] = 1;
    pool.push(it);
  });

  pool.sort(function (a, b) { return b.kw.score - a.kw.score; });
  var hasKey = !!getProp_('GEMINI_API_KEY', '');
  if (hasKey) pool = pool.slice(0, CFG.GEMINI_MAX_ITEMS_PER_RUN);

  var accepted = [], skipped = 0;
  for (var b = 0; b < pool.length; b += CFG.GEMINI_BATCH) {
    if (timeLeft_(start) < CFG.GEMINI_MIN_LEFT_MS) { notes.push('Hết giờ khi phân loại'); break; }
    var batch = pool.slice(b, b + CFG.GEMINI_BATCH);
    var ai = null;
    if (hasKey) {
      try { ai = geminiClassify_(batch); } catch (e) { stats.errors++; notes.push(e.message.slice(0, 150)); }
    }
    batch.forEach(function (it, k) {
      var c = ai && ai[k] ? ai[k] : fallbackClassify_(it);
      if (Number(c.lien_quan) < CFG.MIN_AI_RELEVANCE) return;
      // Lọc chặt: chỉ giữ VBQPPL, dự thảo, vi phạm, xử lý; hoặc bài rất liên quan
      var focus = CFG.SOCIAL_FOCUS_TYPES.indexOf(String(c.loai_tin)) !== -1;
      if (!focus && Number(c.lien_quan) < CFG.SOCIAL_MIN_RELEVANCE) { skipped++; return; }
      it.ai = c;
      accepted.push(it);
    });
  }

  // Fanpage/tài khoản mới: chỉ thêm khi đã có bài được nhận, hoặc từ khóa khớp mạnh (>= 2)
  var acceptedKeys = {};
  accepted.forEach(function (it) { acceptedKeys[it.sourceKey] = 1; });
  Object.keys(accounts).forEach(function (key) {
    if (ctx.byKey[key] !== undefined || /^facebook\.com\/groups\//.test(key)) return;
    var it = accounts[key];
    if (!acceptedKeys[key] && it.kw.score < 2) return;
    var url = 'https://www.' + key;
    if (addProposedSource_(ctx, key, it.sourceName, 'Serper', it.platform, url, 'Xuất hiện trong kết quả Google: ' + it.title.slice(0, 120))) {
      stats.newSources++;
    }
  });

  var rows = accepted.map(function (it) {
    return newsRow_(ctx, it, CFG.REVIEW_SOCIAL, 'Mạng xã hội, cần kiểm chứng' + (it.viaGoogle ? '; link qua Google, mở bằng trình duyệt' : ''));
  });
  appendObjects_(ctx.news, rows);
  stats.written = rows.length;
  if (skipped) notes.push('Bỏ ' + skipped + ' bài tin chung (không thuộc nhóm trọng tâm)');

  // Thống kê nguồn
  var scan = {}, rel = {};
  pool.forEach(function (it) { scan[it.sourceKey] = (scan[it.sourceKey] || 0) + 1; });
  accepted.forEach(function (it) { rel[it.sourceKey] = (rel[it.sourceKey] || 0) + 1; });
  Object.keys(scan).forEach(function (k) {
    var i = ctx.byKey[k]; if (i === undefined) return;
    var r = ctx.src.rows[i];
    ctx.src.set(r, 'Số tin quét', (Number(ctx.src.get(r, 'Số tin quét')) || 0) + scan[k]);
    ctx.src.set(r, 'Số tin liên quan', (Number(ctx.src.get(r, 'Số tin liên quan')) || 0) + (rel[k] || 0));
  });
}
