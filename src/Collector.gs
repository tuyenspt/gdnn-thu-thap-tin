/**
 * Tác vụ chạy mỗi giờ: lấy tin từ các nguồn đang theo dõi, quét Google News, lọc, phân loại bằng Gemini,
 * ghi vào tab Tin tức và tự thêm nguồn mới vào tab Nguồn tin.
 */
function chayThuThap() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { console.log('Đang có lần chạy khác, bỏ qua.'); logSkip_('Thu thập tin'); return; }
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var notes = [];
  var logRow = 0;
  try { logRow = logRunStart_('Thu thập tin'); } catch (e) { console.error(e); }
  RUN_PROGRESS_ = { row: logRow, start: start };
  try {
    progress_('nạp Sheet');
    var ctx = loadContext_();
    var cands = [];

    // 1. Nguồn trực tiếp (RSS hoặc Google News site:)
    var due = dueSources_(ctx);
    stats.sources = due.length;
    collectFromSources_(ctx, due, cands, stats, start, notes);

    // 2. Google News theo từ khóa (bắt báo ngoài danh sách)
    if (timeLeft_(start) > 90000) { progress_('Google News theo từ khóa'); collectFromGNews_(ctx, cands, stats); }

    // 3. Lọc, phân loại, ghi
    progress_('lọc và phân loại ' + cands.length + ' tin');
    processCandidates_(ctx, cands, stats, start, notes);
    progress_('lưu Sheet');
    saveContext_(ctx);

    // 4. Dò RSS cho nguồn chưa có (làm sau cùng, mỗi lần ít nguồn, vì trang cơ quan nhà nước
    //    có thể treo tới 60 giây mỗi lần tải và từng làm cả lần chạy bị dừng ở 6 phút)
    if (discoverFeeds_(ctx, start, notes)) saveContext_(ctx);
    progress_('gửi thông báo');
    try { thongBaoTinMoi_(); } catch (e) { notes.push('Thông báo: ' + e.message.slice(0, 100)); }
  } catch (e) {
    stats.errors++; notes.push('LỖI: ' + e.message);
    console.error(e.stack || e);
  } finally {
    try { logRun_('Thu thập tin', stats, start, notes.join('; ').slice(0, 500), logRow); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

/** Nạp dữ liệu hai tab vào bộ nhớ. */
function loadContext_() {
  var src = openTable_(CFG.TAB_NGUON);
  var news = openTable_(CFG.TAB_TIN);
  var ctx = { src: src, news: news, byKey: {}, links: {}, titles: {}, nextId: 1, srcLog: [], maxStt: 0 };

  src.rows.forEach(function (r, i) {
    var key = String(src.get(r, 'Khóa nguồn') || '').trim();
    if (!key) {
      key = sourceKeyOf_(src.get(r, 'Địa chỉ (URL)'));
      if (key) src.set(r, 'Khóa nguồn', key);
    }
    if (key && !(key in ctx.byKey)) ctx.byKey[key] = i;
    var stt = Number(src.get(r, 'STT')) || 0;
    if (stt > ctx.maxStt) ctx.maxStt = stt;
  });

  news.rows.forEach(function (r) {
    var l = linkKey_(news.get(r, 'Link bài gốc'));
    if (l) ctx.links[l] = 1;
    var t = titleKey_(news.get(r, 'Tiêu đề'));
    if (t) ctx.titles[t] = 1;
    var m = String(news.get(r, 'Mã tin')).match(/(\d+)/);
    if (m && +m[1] >= ctx.nextId) ctx.nextId = +m[1] + 1;
  });
  return ctx;
}

/** Ghi lại các cột thống kê của tab Nguồn tin và nhật ký nguồn. */
function saveContext_(ctx) {
  var cols = SOURCE_EXTRA_COLS.filter(function (c) { return c !== 'Khóa trạng thái'; }).concat(['Trạng thái nguồn']);
  writeColumns_(ctx.src, cols);
  logRows_(CFG.TAB_NK_NGUON, ctx.srcLog);
  ctx.srcLog = [];
}

var NO_DIRECT_TYPES = ['Facebook', 'TikTok', 'YouTube', 'Nhà cung cấp dữ liệu', 'Người dùng gửi', 'Công cụ tìm kiếm'];

/** Chọn các nguồn web cần lấy trong lần chạy này. */
function dueSources_(ctx) {
  var s = ctx.src, now = new Date(), out = [];
  s.rows.forEach(function (r, i) {
    var key = s.get(r, 'Khóa nguồn');
    if (!key || isSocialKey_(key)) return;
    if (NO_DIRECT_TYPES.indexOf(String(s.get(r, 'Loại nguồn'))) !== -1) return;
    var st = String(s.get(r, 'Trạng thái nguồn'));
    if (st === CFG.STATUS.ACTIVE || st === CFG.STATUS.TRIAL) { out.push(i); return; }
    if (st === CFG.STATUS.DOWNGRADED) {
      var last = parseDate_(s.get(r, 'Lần lấy cuối'));
      if (!last || daysBetween_(last, now) * 24 >= CFG.DOWNGRADED_FETCH_HOURS) out.push(i);
    }
  });
  return out;
}

/** Nguồn chỉ được dùng qua hợp đồng (không cào trực tiếp). */
function noScrape_(s, r) {
  var txt = normalize_(s.get(r, 'Ghi chú') + ' ' + s.get(r, 'Phương pháp thu thập'));
  return txt.indexOf('khong cao') !== -1 || txt.indexOf('hop dong') !== -1;
}

function collectFromSources_(ctx, due, cands, stats, start, notes) {
  var s = ctx.src, now = new Date();
  var jobs = []; // {i, url, mode}

  // Nguồn chưa có RSS thì dùng ngay Google News site:, việc dò RSS để cuối lần chạy (discoverFeeds_)
  due.forEach(function (i) {
    var r = s.rows[i];
    var key = s.get(r, 'Khóa nguồn');
    var feed = feedOf_(s, r);
    if (/^https?:\/\//i.test(feed)) jobs.push({ i: i, url: feed, mode: 'RSS' });
    else jobs.push({ i: i, url: gnewsUrl_('site:' + key + ' (nghề OR "thường xuyên" OR "trung cấp" OR "9+")'), mode: 'Google News site:' });
  });

  for (var b = 0; b < jobs.length && timeLeft_(start) > 120000; b += 10) {
    var batch = jobs.slice(b, b + 10);
    progress_('tải nguồn ' + (b + 1) + '-' + (b + batch.length) + '/' + jobs.length + ': ' + batch.map(function (j) { return domainOf_(j.url) === 'news.google.com' ? 'gn:' + ctx.src.get(ctx.src.rows[j.i], 'Khóa nguồn') : domainOf_(j.url); }).join(', '));
    var res = fetchMany_(batch.map(function (j) { return j.url; }));
    batch.forEach(function (j, k) {
      var r = s.rows[j.i];
      s.set(r, 'Lần lấy cuối', fmtDate_(now));
      if (!res[k].ok) {
        stats.errors++;
        s.set(r, 'Lỗi liên tiếp', (Number(s.get(r, 'Lỗi liên tiếp')) || 0) + 1);
        if (j.mode === 'RSS' && Number(s.get(r, 'Lỗi liên tiếp')) >= 5) s.set(r, 'RSS đã xác minh', ''); // RSS hỏng: dò lại
        return;
      }
      s.set(r, 'Lỗi liên tiếp', 0);
      var key = s.get(r, 'Khóa nguồn');
      parseFeed_(res[k].text).forEach(function (it) {
        it.sourceKey = key;
        it.sourceName = s.get(r, 'Tên nguồn');
        it.channel = j.mode;
        cands.push(it);
      });
    });
  }
  if (jobs.length && timeLeft_(start) <= 120000) notes.push('Hết giờ, còn nguồn chưa quét');
}

/** RSS đã xác minh của nguồn, hoặc RSS khai báo sẵn, hoặc '' / 'KHÔNG|ngày'. */
function feedOf_(s, r) {
  var feed = String(s.get(r, 'RSS đã xác minh') || '').trim();
  var declared = String(s.get(r, 'RSS / API') || '').trim();
  if (!feed && /^https?:\/\//i.test(declared)) feed = declared;
  return feed;
}

/**
 * Dò RSS cho tối đa CFG.FEED_DISCOVERY_PER_RUN nguồn chưa có RSS (hoặc dò thất bại từ 7 ngày trước).
 * Ghi dấu "KHÔNG|ngày" vào Sheet TRƯỚC khi dò, để nếu trang treo làm lần chạy bị dừng thì lần sau không dò lại trang đó.
 * Trả về true nếu có thay đổi cần lưu.
 */
function discoverFeeds_(ctx, start, notes) {
  var s = ctx.src, now = new Date(), today = Utilities.formatDate(now, CFG.TZ, 'yyyy-MM-dd');
  var col = s.col('RSS đã xác minh');
  if (col < 0) return false;
  var done = 0;
  var due = dueSources_(ctx);
  for (var n = 0; n < due.length; n++) {
    if (done >= CFG.FEED_DISCOVERY_PER_RUN) break;
    if (timeLeft_(start) < CFG.FEED_DISCOVERY_MIN_LEFT_MS) { notes.push('Để dò RSS lần sau'); break; }
    var i = due[n], r = s.rows[i];
    if (noScrape_(s, r)) continue;
    var feed = feedOf_(s, r);
    if (/^https?:\/\//i.test(feed)) continue;
    if (/^KHÔNG\|/.test(feed)) {
      var d = parseDate_(feed.split('|')[1]);
      if (!d || daysBetween_(d, now) < 7) continue;
    }
    var key = s.get(r, 'Khóa nguồn');
    var mark = 'KHÔNG|' + today;
    s.set(r, 'RSS đã xác minh', mark);
    s.sheet.getRange(s.headerRow + 1 + i, col + 1).setValue(mark);
    SpreadsheetApp.flush();
    done++;
    var t0 = Date.now();
    progress_('dò RSS ' + key);
    var found = discoverFeed_(s.get(r, 'Địa chỉ (URL)') || ('https://' + key));
    if (found) s.set(r, 'RSS đã xác minh', found);
    logSource_(ctx.srcLog, key, s.get(r, 'Tên nguồn'), found ? 'Tìm thấy RSS' : 'Không có RSS, dùng Google News site:', '', '', '', found || '');
    notes.push('Dò RSS ' + key + ' (' + Math.round((Date.now() - t0) / 1000) + 's): ' + (found ? 'có' : 'không'));
  }
  return done > 0;
}

function collectFromGNews_(ctx, cands, stats) {
  var urls = CFG.GNEWS_QUERIES.map(gnewsUrl_);
  var res = fetchMany_(urls);
  res.forEach(function (r) {
    if (!r.ok) { stats.errors++; return; }
    parseFeed_(r.text).forEach(function (it) {
      var key = sourceKeyOf_(it.sourceUrl);
      if (!key) return;
      it.sourceKey = key;
      it.channel = 'Google News';
      var idx = ctx.byKey[key];
      if (idx !== undefined) it.sourceName = ctx.src.get(ctx.src.rows[idx], 'Tên nguồn') || it.sourceName;
      cands.push(it);
    });
  });
}

/** Lọc trùng, lọc từ khóa, phân loại bằng Gemini, ghi tin và tự thêm nguồn. */
function processCandidates_(ctx, cands, stats, start, notes) {
  var now = new Date();
  var seenL = {}, seenT = {};
  var pool = [];
  var scanCount = {}, relCount = {};

  cands.forEach(function (it) {
    if (it.date && daysBetween_(it.date, now) > CFG.MAX_AGE_DAYS) return;
    var lk = linkKey_(it.link), tk = titleKey_(it.title);
    if (ctx.links[lk] || ctx.titles[tk] || seenL[lk] || seenT[tk]) return;
    seenL[lk] = 1; seenT[tk] = 1;
    var src = ctx.byKey[it.sourceKey];
    if (src !== undefined && String(ctx.src.get(ctx.src.rows[src], 'Trạng thái nguồn')) === CFG.STATUS.BLOCKED) return;
    if (src === undefined && (isSpam_(it.sourceKey, it.sourceName) || isAggregator_(it.sourceKey))) return;
    // Google News thêm " - Tên báo" vào tiêu đề
    if (it.channel === 'Google News' || /Google News/.test(it.channel)) it.title = it.title.replace(/\s+-\s+[^-]{2,60}$/, '');
    it.kw = keywordScore_(it.title + ' ' + it.summary);
    if (it.kw.score === 0) { scanCount[it.sourceKey] = (scanCount[it.sourceKey] || 0) + 1; return; }
    pool.push(it);
  });

  pool.sort(function (a, b) { return b.kw.score - a.kw.score; });
  var hasKey = !!getProp_('GEMINI_API_KEY', '');
  var limit = hasKey ? CFG.GEMINI_MAX_ITEMS_PER_RUN : pool.length;
  pool = pool.slice(0, limit);
  stats.scanned = cands.length;

  var accepted = [];
  for (var b = 0; b < pool.length; b += CFG.GEMINI_BATCH) {
    if (timeLeft_(start) < CFG.GEMINI_MIN_LEFT_MS) { notes.push('Hết giờ khi phân loại, phần còn lại để lần sau'); break; }
    var batch = pool.slice(b, b + CFG.GEMINI_BATCH);
    var ai = null;
    if (hasKey) {
      progress_('Gemini lô ' + (b / CFG.GEMINI_BATCH + 1) + ' (' + batch.length + ' tin)');
      try { ai = geminiClassify_(batch); } catch (e) { stats.errors++; notes.push(e.message.slice(0, 150)); }
    }
    batch.forEach(function (it, k) {
      var c = ai && ai[k] ? ai[k] : fallbackClassify_(it);
      if (ai && !ai[k]) return; // Gemini bỏ sót: để lần sau
      scanCount[it.sourceKey] = (scanCount[it.sourceKey] || 0) + 1;
      if (Number(c.lien_quan) < CFG.MIN_AI_RELEVANCE) return;
      relCount[it.sourceKey] = (relCount[it.sourceKey] || 0) + 1;
      it.ai = c;
      accepted.push(it);
    });
  }

  // Tự thêm nguồn mới từ những tin đã đạt
  accepted.forEach(function (it) {
    if (ctx.byKey[it.sourceKey] === undefined) {
      if (addProposedSource_(ctx, it.sourceKey, it.sourceName, 'Google News', 'web', '')) stats.newSources++;
    }
  });

  // Ghi tin
  var rows = accepted.map(function (it) { return newsRow_(ctx, it, CFG.REVIEW_NEWS, ''); });
  appendObjects_(ctx.news, rows);
  stats.written = rows.length;

  // Cộng dồn thống kê nguồn
  Object.keys(scanCount).forEach(function (k) {
    var i = ctx.byKey[k]; if (i === undefined) return;
    var r = ctx.src.rows[i];
    ctx.src.set(r, 'Số tin quét', round1_((Number(ctx.src.get(r, 'Số tin quét')) || 0) + scanCount[k]));
    ctx.src.set(r, 'Số tin liên quan', round1_((Number(ctx.src.get(r, 'Số tin liên quan')) || 0) + (relCount[k] || 0)));
  });
}

function round1_(x) { return Math.round(x * 10) / 10; }

/** Phân loại bằng từ khóa khi không có/không gọi được Gemini. */
function fallbackClassify_(it) {
  var kw = it.kw || keywordScore_(it.title + ' ' + it.summary);
  var type = kw.types[0] || 'Tin chung, sự kiện';
  return {
    lien_quan: Math.min(1, kw.score / 4),
    chu_de: kw.topics[0] || '', loai_tin: type,
    muc_do: /VBQPPL|Sửa đổi|Xử lý/.test(type) ? 'Cao' : (/Vi phạm|Dự thảo/.test(type) ? 'Trung bình' : 'Thấp'),
    dia_phuong: '', co_so: '', so_hieu: '', ngay_hieu_luc: '',
    tom_tat: (it.summary || '').slice(0, 300), _fallback: true
  };
}

/** Tạo object dòng Tin tức. */
function newsRow_(ctx, it, review, note) {
  var c = it.ai || {};
  var id = 'T' + ('0000' + ctx.nextId++).slice(-Math.max(4, String(ctx.nextId - 1).length));
  ctx.links[linkKey_(it.link)] = 1;
  ctx.titles[titleKey_(it.title)] = 1;
  return {
    'Mã tin': id,
    'Ngày đăng': it.date ? fmtDate_(it.date) : '',
    'Ngày thu thập': fmtDate_(new Date()),
    'Tiêu đề': it.title,
    'Nguồn': it.sourceName || it.sourceKey,
    'Link bài gốc': it.link,
    'Chủ đề': c.chu_de || '',
    'Loại tin': c.loai_tin || '',
    'Địa phương': c.dia_phuong || '',
    'Cơ sở được nêu tên': c.co_so || '',
    'Số hiệu văn bản': c.so_hieu || '',
    'Ngày hiệu lực': c.ngay_hieu_luc || '',
    'Tóm tắt': c.tom_tat || '',
    'Mức độ': c.muc_do || '',
    'Trạng thái kiểm duyệt': review,
    'Ghi chú': [c._fallback ? 'Phân loại theo từ khóa' : '', note].filter(String).join('; '),
    'Khóa nguồn': it.sourceKey,
    'Kênh thu thập': it.channel,
    'Điểm liên quan': c.lien_quan === undefined ? '' : round1_(Number(c.lien_quan) * 100) / 100
  };
}

/**
 * Thêm một nguồn trạng thái "Nguồn đề xuất". kind: 'web' | 'Facebook' | 'TikTok'.
 * Trả về true nếu đã thêm. Tuân thủ trần nguồn mới/ngày và bộ lọc rác.
 */
function addProposedSource_(ctx, key, name, origin, kind, url, reason) {
  if (!key || ctx.byKey[key] !== undefined) return false;
  var domain = key.split('/')[0];
  if (isAggregator_(domain) && !isSocialKey_(key)) return false;
  if (isSpam_(key, name)) {
    logSource_(ctx.srcLog, key, name, 'Từ chối nguồn rác', '', '', '', 'Khớp mẫu rác');
    return false;
  }
  if (dailyCounter_('newsrc') >= CFG.MAX_NEW_SOURCES_PER_DAY) return false;
  dailyCounter_('newsrc', 1);

  var gov = /\.gov\.vn$/.test(domain);
  var social = kind === 'Facebook' || kind === 'TikTok';
  var o = {
    'STT': ++ctx.maxStt,
    'Tên nguồn': name || key,
    'Nhóm nguồn': social ? 'C. Mạng xã hội' : (gov ? 'A. Cơ quan nhà nước' : 'B. Báo điện tử'),
    'Loại nguồn': social ? kind : (gov ? 'Cổng thông tin' : 'Báo điện tử'),
    'Địa chỉ (URL)': url || ('https://' + key),
    'RSS / API': social ? 'Không' : 'Chưa xác minh',
    'Phương pháp thu thập': social ? 'Serper (Google Search)' : 'RSS tự dò, hoặc Google News site:',
    'Tần suất': social ? 'Hằng ngày' : 'Mỗi giờ',
    'Nội dung cần lấy': 'Tin GDNN, GDTX, trung cấp, hệ 9+, liên kết đào tạo',
    'Trạng thái nguồn': CFG.STATUS.PROPOSED,
    'Ghi chú': 'Tự phát hiện',
    'Khóa nguồn': key,
    'Nguồn phát hiện': origin,
    'Ngày thêm': fmtDate_(new Date()),
    'Ngày đổi trạng thái': fmtDate_(new Date()),
    'Lý do trạng thái': reason || 'Có tin liên quan qua ' + origin,
    'Số tin quét': 0, 'Số tin liên quan': 0, 'Lỗi liên tiếp': 0
  };
  appendObjects_(ctx.src, [o]);
  ctx.byKey[key] = ctx.src.rows.length - 1;
  logSource_(ctx.srcLog, key, o['Tên nguồn'], 'Thêm nguồn đề xuất', '', CFG.STATUS.PROPOSED, '', o['Lý do trạng thái']);
  return true;
}
