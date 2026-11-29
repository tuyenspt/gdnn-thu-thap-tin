/** Gọi Gemini API: phân loại, tóm tắt tin và tìm bài/tài khoản Facebook, TikTok công khai qua Google Search. */

function geminiKey_() {
  var k = getProp_('GEMINI_API_KEY', '');
  if (!k) throw new Error('Chưa có GEMINI_API_KEY trong Script Properties (Cài đặt dự án > Thuộc tính tập lệnh).');
  return k;
}

function geminiCall_(body) {
  var model = getProp_('GEMINI_MODEL', CFG.GEMINI_MODEL_DEFAULT);
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var opts = {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': geminiKey_() },
    payload: JSON.stringify(body)
  };
  for (var attempt = 0; attempt < 3; attempt++) {
    var r = UrlFetchApp.fetch(url, opts);
    var code = r.getResponseCode();
    if (code === 200) return JSON.parse(r.getContentText());
    if (code === 429 || code >= 500) { Utilities.sleep(4000 * (attempt + 1)); continue; }
    throw new Error('Gemini lỗi HTTP ' + code + ': ' + r.getContentText().slice(0, 300));
  }
  throw new Error('Gemini quá tải (429/5xx) sau 3 lần thử');
}

function geminiText_(resp) {
  try {
    return resp.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
  } catch (e) { return ''; }
}

/** Lấy JSON trong câu trả lời (bỏ ```json ... ``` nếu có). */
function extractJson_(text) {
  if (!text) return null;
  var t = text.replace(/```json|```/gi, '').trim();
  try { return JSON.parse(t); } catch (e) { /* thử cắt */ }
  var s = Math.min.apply(null, [t.indexOf('{'), t.indexOf('[')].filter(function (x) { return x >= 0; }).concat([Infinity]));
  var e2 = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (s === Infinity || e2 <= s) return null;
  try { return JSON.parse(t.slice(s, e2 + 1)); } catch (e) { return null; }
}

function listTopics_() { return Object.keys(CFG.TOPIC_KEYWORDS); } // hàm, để không phụ thuộc thứ tự nạp file
var LIST_TYPES = ['VBQPPL mới ban hành', 'Dự thảo lấy ý kiến', 'Sửa đổi, bãi bỏ, hết hiệu lực',
  'Hướng dẫn, công văn chỉ đạo', 'Vi phạm được phản ánh', 'Xử lý, kết luận thanh tra', 'Tin chung, sự kiện'];
var LIST_LEVELS = ['Cao', 'Trung bình', 'Thấp'];

/**
 * Phân loại và tóm tắt một lô tin. items: [{title, summary, sourceName}].
 * Trả về mảng cùng độ dài: {lien_quan, chu_de, loai_tin, muc_do, dia_phuong, co_so, so_hieu, ngay_hieu_luc, tom_tat} hoặc null.
 */
function geminiClassify_(items) {
  var lines = items.map(function (it, i) {
    return i + '. [' + (it.sourceName || '') + '] ' + it.title + ' | ' + (it.summary || '').slice(0, 400);
  }).join('\n');
  var prompt =
    'Bạn là chuyên viên theo dõi tin về giáo dục nghề nghiệp (GDNN), giáo dục thường xuyên (GDTX), trường trung cấp, ' +
    'hệ 9+ / trung học nghề và liên kết đào tạo với doanh nghiệp tại Việt Nam. Trọng tâm: thay đổi văn bản quy phạm pháp luật ' +
    'và vi phạm được phản ánh.\n' +
    'Với mỗi tin dưới đây, đánh giá và trả về JSON theo lược đồ. Quy tắc:\n' +
    '- lien_quan: 0 đến 1, mức liên quan tới các chủ đề trên (tin đại học, phổ thông thuần túy thì thấp).\n' +
    '- chu_de: một trong ' + JSON.stringify(listTopics_()) + '.\n' +
    '- loai_tin: một trong ' + JSON.stringify(LIST_TYPES) + '.\n' +
    '- muc_do: Cao nếu là VBQPPL mới/sửa đổi hoặc vi phạm nghiêm trọng; Trung bình; Thấp.\n' +
    '- dia_phuong: tỉnh/thành được nêu, hoặc "Toàn quốc".\n' +
    '- co_so: tên trường/trung tâm/doanh nghiệp được nêu tên, nếu có.\n' +
    '- so_hieu: số hiệu văn bản (ví dụ 124/2025/QH15), nếu có. ngay_hieu_luc: dd/MM/yyyy nếu có.\n' +
    '- tom_tat: 1 đến 2 câu tiếng Việt, chỉ dựa trên nội dung đã cho, không suy đoán.\n\nDanh sách tin:\n' + lines;

  var schema = {
    type: 'ARRAY',
    items: {
      type: 'OBJECT',
      properties: {
        i: { type: 'INTEGER' }, lien_quan: { type: 'NUMBER' }, chu_de: { type: 'STRING' }, loai_tin: { type: 'STRING' },
        muc_do: { type: 'STRING' }, dia_phuong: { type: 'STRING' }, co_so: { type: 'STRING' }, so_hieu: { type: 'STRING' },
        ngay_hieu_luc: { type: 'STRING' }, tom_tat: { type: 'STRING' }
      },
      required: ['i', 'lien_quan', 'chu_de', 'loai_tin', 'muc_do', 'tom_tat']
    }
  };
  var resp = geminiCall_({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: schema }
  });
  var arr = extractJson_(geminiText_(resp)) || [];
  var out = items.map(function () { return null; });
  arr.forEach(function (o) { if (o && o.i >= 0 && o.i < out.length) out[o.i] = o; });
  return out;
}

/** Lấy URL thật từ đường dẫn chuyển hướng của Google Search grounding. */
function resolveRedirect_(uri) {
  try {
    var r = UrlFetchApp.fetch(uri, { followRedirects: false, muteHttpExceptions: true });
    var h = r.getHeaders();
    return h.Location || h.location || uri;
  } catch (e) { return uri; }
}

/**
 * Nhờ Gemini (có Google Search) tìm bài đăng/video và tài khoản Facebook, TikTok công khai về một chủ đề.
 * Trả về {posts:[...], accounts:[...], groundedUrls:[...]}.
 */
function geminiFindSocial_(topic) {
  var prompt =
    'Dùng Google Search, tìm các bài đăng và video CÔNG KHAI trên Facebook và TikTok tại Việt Nam trong 7 ngày gần đây về: ' + topic +
    '. Ưu tiên: thay đổi chính sách, văn bản pháp luật; phản ánh vi phạm, lừa đảo tuyển sinh, bằng cấp; tin từ cơ quan quản lý, trường, báo chí. ' +
    'Đồng thời liệt kê fanpage/tài khoản công khai đăng thường xuyên về chủ đề này (cơ quan nhà nước, trường, báo, người làm nội dung giáo dục). ' +
    'KHÔNG đưa nhóm kín, tài khoản cá nhân riêng tư. Chỉ đưa URL bạn thực sự thấy trong kết quả tìm kiếm, không tự tạo URL. ' +
    'Chỉ trả về JSON, không giải thích, theo mẫu:\n' +
    '{"posts":[{"url":"","nen_tang":"Facebook|TikTok","tai_khoan":"","tai_khoan_url":"","tieu_de":"","ngay_dang":"dd/MM/yyyy","tom_tat":"",' +
    '"chu_de":"","loai_tin":"","dia_phuong":"","co_so":""}],' +
    '"accounts":[{"ten":"","url":"","nen_tang":"Facebook|TikTok","loai":"Cơ quan nhà nước|Trường|Báo chí|Cá nhân sáng tạo nội dung|Khác","ly_do":""}]}\n' +
    'chu_de chọn trong ' + JSON.stringify(listTopics_()) + '; loai_tin chọn trong ' + JSON.stringify(LIST_TYPES) + '.';

  var resp = geminiCall_({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2 }
  });
  var data = extractJson_(geminiText_(resp)) || {};
  var grounded = [];
  try {
    (resp.candidates[0].groundingMetadata.groundingChunks || []).forEach(function (c) {
      if (c.web && c.web.uri) grounded.push(resolveRedirect_(c.web.uri));
    });
  } catch (e) { /* không có grounding */ }
  return { posts: data.posts || [], accounts: data.accounts || [], groundedUrls: grounded };
}
