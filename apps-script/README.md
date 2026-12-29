# MOoN 사전 컨설팅 응답 수집 (Apps Script) — 연결 방법

고객이 로그인 없이 보낸 **프리체크 / 웨딩 체크 응답 + 사진**을
Google Drive 폴더와 스프레드시트에 자동으로 모으는 코드입니다.

- 스프레드시트: `MOoN 프리체크·웨딩 응답`
  https://docs.google.com/spreadsheets/d/1eM1louk7nYCHMqF92UQiuWDZuJUKQZ-tNObGt7_jF9A/edit
  (탭 `프리체크`, `웨딩` — 헤더 행은 이미 들어 있음)
- 사진 폴더: `MOoN 사전컨설팅 응답`
  https://drive.google.com/drive/folders/1bM247oUXJvKwuxOWxAnXG87nU3_nzrrR
- 코드: `apps-script/Code.gs` (위 ID들이 상수로 이미 들어 있음)

## 1분 수동 단계 (처음 한 번만)

1. https://script.google.com → **새 프로젝트**
2. 편집기의 기본 내용을 지우고 `Code.gs` 전체를 붙여넣고 저장(💾)
3. 오른쪽 위 **배포 → 새 배포**
   - 유형 선택: **웹 앱**
   - 실행 계정: **나**
   - 액세스 권한: **모든 사용자** (Anyone)
4. **배포** → 승인(처음 한 번) → 나오는 **웹 앱 URL**(`https://script.google.com/macros/s/.../exec`) 복사
5. 저장소 `crystalmoon-netizen/MOoN`의 아래 두 파일을 열어
   ```js
   var SUBMIT_ENDPOINT = "";
   ```
   안에 복사한 URL을 넣고 커밋·푸시
   - `precheck/index.html`
   - `wedding/index.html`
6. 확인: 고객 링크로 응답 1개를 보내

   - 스프레드시트 `프리체크` / `웨딩` 탭에 새 줄이 생김
   - Drive `MOoN 사전컨설팅 응답 → 프리체크 / 웨딩 → 날짜_성함` 폴더에 사진 저장
   - 고객 화면에 **"잘 전달됐어요 · 접수번호 …"** 표시

## 연결 전 동작

`SUBMIT_ENDPOINT`가 비어 있으면 고객 화면은 거짓으로 "전송 완료"를 보여 주지 않고
**"자동 전송이 연결되기 전"** 안내와 함께

- 결과 요약 이미지 저장(사진 포함, 카톡 공유/저장)
- 결과 링크 복사 (`?view=1`, 텍스트만 — 사진은 링크에 담기지 않음)

로 폴백합니다. 디자이너 링크 시트(`?designer=1`) 아래에도 연결 상태가 표시됩니다.

## 테스트

- `doGet(?action=ping)` → `{"ok":true,"service":"MOoN preconsult","time":"..."}` (응답 데이터는 GET으로 노출하지 않음)
- 응답 본문 예시(고객 페이지가 보내는 JSON):
  ```json
  {
    "type": "precheck",
    "version": 1,
    "submittedAt": "2026-12-29T06:00:00.000Z",
    "fields": { "name": "김민지", "services": ["빈티지펌"], "...": "..." },
    "photos": [ { "kind": "before", "mime": "image/jpeg", "data": "/9j/4AAQ..." } ]
  }
  ```
- 사진은 고객 기기에서 최대 1280px·JPEG로 줄여 보내고(장당 약 400KB 이하), 최대 4장까지 받습니다.
