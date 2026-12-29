/**
 * MOoN · 사전 컨설팅 응답 수집 (방문 전 프리체크 / 웨딩 사전 체크)
 * ------------------------------------------------------------
 * 고객이 로그인 없이 보낸 텍스트 + 사진(base64)을 받아
 *  1) Google Drive 폴더에 사진 저장
 *  2) Google 스프레드시트의 「프리체크」 / 「웨딩」 탭에 한 줄 추가
 *  3) 접수 ID와 사진 링크를 돌려줌
 *
 * 사용 방법 (약 1분)
 *  1. https://script.google.com → 새 프로젝트 → 이 파일 전체를 붙여넣고 저장
 *  2. 배포 → 새 배포 → 유형: 웹 앱
 *       · 실행 계정: 나
 *       · 액세스 권한: 모든 사용자 (Anyone)
 *  3. 배포 후 나오는 웹 앱 URL(.../exec)을 복사해
 *     MOoN/precheck/index.html · MOoN/wedding/index.html 두 파일의
 *     SUBMIT_ENDPOINT = "" 안에 붙여넣고 GitHub에 올리면 끝.
 */

var SPREADSHEET_ID = '1eM1louk7nYCHMqF92UQiuWDZuJUKQZ-tNObGt7_jF9A';
var ROOT_FOLDER_ID  = '1bM247oUXJvKwuxOWxAnXG87nU3_nzrrR';
var TZ = 'Asia/Seoul';
var MAX_PHOTOS = 4;
var MAX_PAYLOAD_CHARS = 9000000;

var SHEET_NAME = { precheck: '프리체크', wedding: '웨딩' };
var SUBFOLDER  = { precheck: '프리체크', wedding: '웨딩' };

var HEADERS = {
  precheck: [
    '접수시각', '응답ID', '성함', '방문예정일', '방문구분', '연락처·카톡', '인스타·SNS',
    '원하는 시술·관심 메뉴', '평소 고민', '최근 1년 블랙·어두운 염색', '탈색·셀프염색 이력',
    '매직·볼륨매직·열펌 이력', '두피 민감도', '원하는 무드', '원하는 기장', '원하는 컬감',
    '원하는 컬러 톤', '절대 피할 요소', '아침 손질 스타일', '남기실 말씀',
    '사진 수', '지금 머리 사진', '원하는 스타일 사진', '사진 폴더', '연결 메모'
  ],
  wedding: [
    '접수시각', '응답ID', '대상', '성함', '예정일', '본식·촬영 구분', '샵·메이크업 진행',
    '연락처·SNS', '전체 무드', '드레스 라인', '넥라인', '드레스 소재', '헤어 연출',
    '베일·액세서리', '현재 기장', '염색·새치 고민', '절대 피할 느낌', '수트 컬러', '수트 무드',
    '평소 헤어 기장', '이마·M자·두상 고민', '원하는 느낌', '사전 컷·다운펌·새치',
    '한복·정장 컬러 무드', '관심 시술', '불편하거나 피하고 싶은 스타일',
    '남기실 말씀·걱정되는 부분', '사진', '참고 스타일 사진', '드레스·한복·수트 사진',
    '현재 머리 사진', '사진 폴더', '연결 메모'
  ]
};

var PHOTO_KIND = {
  precheck: { before: '지금 머리', style: '원하는 스타일' },
  wedding:  { ref: '참고 스타일', dress: '드레스·한복·수트', hair: '현재 머리' }
};

var ROLE_LABEL = { bride: '신부', groom: '신랑', parent: '혼주' };

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || '';
  if (action === 'ping') {
    return jsonOut({ ok: true, service: 'MOoN preconsult', time: isoNow() });
  }
  // 응답 데이터는 GET으로 공개하지 않습니다.
  return jsonOut({ ok: true, service: 'MOoN preconsult' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ ok: false, error: 'empty body' });
    }
    var raw = e.postData.contents;
    if (raw.length > MAX_PAYLOAD_CHARS) {
      return jsonOut({ ok: false, error: 'too large' });
    }
    var body = JSON.parse(raw);
    var type = body && body.type;
    if (type !== 'precheck' && type !== 'wedding') {
      return jsonOut({ ok: false, error: 'unknown type' });
    }

    var fields = body.fields || {};
    var photos = Array.isArray(body.photos) ? body.photos.slice(0, MAX_PHOTOS) : [];
    var now = new Date();
    var stamp = Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss');
    var id = type + '-' + Utilities.formatDate(now, TZ, 'yyyyMMdd-HHmmss') + '-' +
             Math.random().toString(36).slice(2, 6);
    var safeName = sanitizeName(fields.name);
    var folderTitle = Utilities.formatDate(now, TZ, 'yyMMdd-HHmm') + '_' + safeName;

    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME[type]);
    if (!sheet) sheet = ss.insertSheet(SHEET_NAME[type]);
    ensureHeader(sheet, HEADERS[type]);

    var root = DriveApp.getFolderById(ROOT_FOLDER_ID);
    var sub = getOrCreateFolder(root, SUBFOLDER[type]);
    var respFolder = sub.createFolder(folderTitle);

    var photoUrls = savePhotos(type, respFolder, id, safeName, photos);

    var row = buildRow(type, stamp, id, fields, photos, photoUrls, respFolder.getUrl());
    sheet.appendRow(row);

    var outPhotos = [];
    Object.keys(photoUrls).forEach(function (kind) {
      photoUrls[kind].forEach(function (url) { outPhotos.push({ kind: kind, url: url }); });
    });

    return jsonOut({
      ok: true,
      id: id,
      row: sheet.getLastRow(),
      photoCount: outPhotos.length,
      photos: outPhotos
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/* ---------- helpers ---------- */

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isoNow() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function sanitizeName(v) {
  var s = String(v || '').replace(/[\\\/:*?"<>|#%&{}$!'@+`=]/g, '').replace(/\s+/g, ' ').trim();
  return s.slice(0, 24) || '고객';
}

function ensureHeader(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
}

function getOrCreateFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function savePhotos(type, folder, id, name, photos) {
  var urls = {};
  var kinds = PHOTO_KIND[type];
  var defaultKind = Object.keys(kinds)[0];
  photos.forEach(function (p, i) {
    if (!p || !p.data) return;
    var kind = kinds[p.kind] ? p.kind : defaultKind;
    var data = String(p.data);
    var comma = data.indexOf(',');
    if (comma > -1) data = data.slice(comma + 1);
    var mime = String(p.mime || 'image/jpeg').toLowerCase();
    var isPng = mime.indexOf('png') > -1;
    var bytes = Utilities.base64Decode(data);
    var blob = Utilities.newBlob(bytes, isPng ? 'image/png' : 'image/jpeg',
      id + '_' + (i + 1) + '_' + kinds[kind] + (isPng ? '.png' : '.jpg'));
    var file = folder.createFile(blob);
    try {
      file.setDescription('MOoN ' + type + ' · ' + name + ' · ' + kinds[kind]);
    } catch (ignore) {}
    if (!urls[kind]) urls[kind] = [];
    urls[kind].push(file.getUrl());
  });
  return urls;
}

function list(v) {
  if (Array.isArray(v)) return v.filter(Boolean).join(', ');
  return v == null ? '' : String(v).trim();
}

function text(v) {
  if (Array.isArray(v)) return list(v);
  return v == null ? '' : String(v).trim();
}

function links(v) {
  if (Array.isArray(v)) return v.join('\n');
  return v == null ? '' : String(v);
}

function buildRow(type, stamp, id, f, photos, urls, folderUrl) {
  var photoCount = 0;
  Object.keys(urls).forEach(function (k) { photoCount += urls[k].length; });
  var memo = text(f.designerNote);

  if (type === 'precheck') {
    var services = list(f.services);
    if (text(f.servicesEtc)) services += (services ? ' / ' : '') + '기타: ' + text(f.servicesEtc);
    return [
      stamp, id, text(f.name), text(f.visitDate), text(f.visitType), text(f.contact), text(f.sns),
      services, list(f.concerns), text(f.blackDye), list(f.bleach), list(f.heat), text(f.scalp),
      text(f.mood), text(f.length), text(f.curl), text(f.colorTone), text(f.avoid),
      text(f.morning), text(f.note),
      photoCount, links(urls.before), links(urls.style), folderUrl, memo
    ];
  }

  return [
    stamp, id, ROLE_LABEL[f.role] || text(f.role), text(f.name), text(f.date), text(f.event),
    text(f.makeup), text(f.contact), text(f.mood),
    text(f.dressLine), text(f.neckline), list(f.fabric), list(f.hairStyle), list(f.accessory),
    text(f.hairLength), list(f.colorCare), text(f.avoidLook),
    text(f.suitColor), text(f.suitMood), text(f.groomLength), list(f.groomConcern),
    text(f.groomFeel), list(f.groomPrep),
    text(f.parentColor), list(f.parentCare), text(f.parentAvoid),
    text(f.note),
    photoCount, links(urls.ref), links(urls.dress), links(urls.hair), folderUrl, memo
  ];
}
