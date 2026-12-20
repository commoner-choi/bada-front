# Badamoyeo Frontend

해양 레저 스팟의 체험별 지수, 위치, 커뮤니티 게시글을 보여주는 Vue 3 기반 프론트엔드입니다. 대시보드에서 체험별 추천 스팟을 확인하고, 모두보기/상세보기에서 스팟 정보와 커뮤니티 기능을 사용할 수 있습니다.

## 기술 스택

- Vue 3
- Vite
- TypeScript
- Axios
- Leaflet
- CSS

## 실행 방법

```bash
npm install
npm run dev
```

프로덕션 빌드:

```bash
npm run build
```

빌드 결과 미리보기:

```bash
npm run preview
```

테스트(vitest, 브라우저 없이 node 에서 실행):

```bash
npm test
```

GitHub Actions 가 PR 과 master push 마다 `npm test` 와 `npm run build` 를 실행합니다.

## 환경 변수

`.env.example`을 참고해 `.env`를 생성합니다.

```bash
VITE_API_BASE_URL=http://localhost:8080
```

`VITE_API_BASE_URL`은 백엔드 API 서버 주소입니다. 예를 들어 백엔드가 `/api` prefix로 서비스된다면 해당 prefix까지 포함해서 설정해야 합니다.

## 주요 기능

- 대시보드
  - 체험별 해양 레저 지수 조회
  - 날짜별 지수 확인
  - 지도 마커 기반 스팟 탐색
  - 추천/상위 스팟 카드 표시

- 모두보기
  - 전체 스팟 목록 조회
  - 체험, 정렬, 지역, 검색어 필터
  - 거리순 정렬을 위한 위치 권한 연동

- 상세보기
  - 스팟 상세 지표 표시
  - 지도에서 위치 확인
  - 즐겨찾기 추가/해제
  - 커뮤니티 게시글/댓글 기능

- 커뮤니티
  - 게시글 작성, 수정, 삭제
  - 이미지 업로드. 휴대폰 사진처럼 큰 사진(5MB 초과, 긴 변 2048px 초과)은 올리기 전에 이 기기에서 긴 변 2048px JPEG로 줄입니다(`src/lib/image-files.ts`).
    전에는 5MB가 넘는 사진을 아예 올릴 수 없었습니다. 9.6MB(1,200만 화소) 사진이 1.5MB가 되었고 줄이는 데 약 0.1초 걸렸습니다(측정).
    EXIF 방향대로 세워 그리므로 세로 사진이 눕지 않고, 위치 정보도 빠집니다(서버도 다시 지웁니다). GIF는 움직임을 지키려고 줄이지 않아 5MB 이하만 받습니다.
  - 이미지 슬라이더 및 클릭 확대 모달
  - 댓글 작성, 수정, 삭제
  - 좋아요 기능
  - 장소 글 목록은 요청 한 번으로 받습니다. 서버 목록 응답에 본문 전체와 사진 전부가 들어 있어 글마다 상세를 다시 부르지 않습니다.
  - 글과 댓글을 이 기기에 저장하지 않습니다. 댓글은 펼칠 때마다 다시 받아 다른 사람이 단 댓글도 보입니다.

- 인증
  - 이메일 로그인/회원가입. 가입할 때 이메일로 받은 6자리 인증번호를 넣어야 합니다.
  - 비밀번호 찾기: 로그인 화면의 "비밀번호를 잊으셨나요?"에서 인증번호를 받아 새 비밀번호를 정하면 바로 로그인됩니다. 다른 기기의 로그인은 끊깁니다.
  - 서버가 보안을 위해 로그인을 끊으면(복사된 로그인 유지 토큰이 쓰인 경우) "로그인이 만료되었습니다" 대신 서버가 알려 준 까닭을 보여 주고 로그인 화면으로 보냅니다.
  - 인증번호는 이메일마다 1분에 한 번 받을 수 있어, 보낸 뒤 "다시 받기 (n초)"로 남은 시간을 보여 줍니다. 서버가 `429`로 거절하면 `Retry-After`만큼 기다립니다.
  - 메일에서 복사한 번호에 공백이 섞여도 숫자 6자리만 남깁니다(`src/lib/email-code.ts`). 입력칸에 `maxlength`를 두지 않은 것은 공백까지 세어 마지막 숫자가 잘리기 때문입니다.
  - 비밀번호 찾기는 가입하지 않은 이메일에도 같은 안내를 보여 줍니다. 가입 여부를 알려 주지 않기 위해서입니다.
  - Google, Naver, Kakao OAuth 진입 버튼
  - accessToken 저장 및 요청 헤더 자동 첨부
  - 401 응답 시 `/auth/refresh`로 accessToken 재발급 후 원 요청 재시도

## API 연동

API 클라이언트는 [src/lib/api.ts](src/lib/api.ts)에 모여 있습니다.

- `apiClient`: Axios 인스턴스
- `authApi`: 가입·비밀번호 찾기 인증번호 요청, 회원가입, 비밀번호 재설정, 로그인, 로그아웃, 토큰 갱신, OAuth URL 생성
- `userApi`: 내 정보, 프로필 수정, 이미지 업로드, 내 게시글/즐겨찾기 조회
- `spotApi`: 대시보드, 마커, 스팟 목록/상세, 즐겨찾기
- `postApi`: 게시글, 이미지, 댓글, 좋아요

백엔드 API 명세는 [postman_collection.json](postman_collection.json)을 참고합니다.

## 인증 및 토큰 처리

로그인/회원가입 성공 시 응답의 `accessToken`을 `localStorage`에 저장합니다. refreshToken은 백엔드가 HttpOnly Cookie로 내려주는 것을 전제로 합니다.

요청 흐름:

1. 일반 API 요청 시 accessToken을 `Authorization: Bearer ...` 헤더에 첨부합니다.
2. 응답이 401이면 `/auth/refresh`를 호출합니다. 단, `/auth/*` 요청의 401(틀린 비밀번호 등)은 갱신하지 않습니다.
   갱신하면 남아 있던 쿠키의 이전 계정 토큰이 저장되기 때문입니다.
3. refresh 성공 시 새 accessToken을 저장하고 실패했던 요청을 한 번 재시도합니다.
4. 서버가 refresh 를 거절하면 accessToken을 지우고 화면의 로그인 상태(사용자 정보, 즐겨찾기, 작성 중인 댓글,
   챗봇 대화)를 모두 비웁니다. 로그인 없이 볼 수 있는 요청은 토큰 없이 한 번 더 보내 화면을 그대로 보여 줍니다.
   서버에 닿지 못한 실패(네트워크 오류)는 로그인을 끝내지 않습니다.
5. 로그인 화면은 `?next=` 로 보던 화면을 기억했다가 로그인 뒤 그곳으로 돌아갑니다. 이 사이트 안의 경로만 받습니다.

동시에 여러 요청이 401을 받아도 refresh 요청은 하나만 실행되도록 공유 Promise로 처리합니다.

## 주요 파일 구조

```text
src/
  App.vue                 # 메인 화면, 라우팅 상태, UI 로직
  main.js                 # Vue 앱 진입점
  style.css               # 전역 스타일
  components/
    LeafletMap.vue        # 지도 컴포넌트
    LoadError.vue         # 장소 조회 실패 안내와 다시 시도 버튼
  lib/
    api.ts                # API 클라이언트와 타입/정규화 유틸
    marine-data.ts        # 체험·지수 타입과 표시 기준
    spot-utils.ts         # 검색, 정렬, 거리 계산 유틸
    date-utils.ts         # 날짜 옵션 유틸
public/
  favicon.svg
  icons.svg
postman_collection.json   # 백엔드 API 명세
```

## 개발 참고

- 현재 라우팅은 Vue Router 없이 `history.pushState`와 내부 `page` 상태로 처리합니다.
- API 응답 구조가 `data`, `result`, `body`로 감싸져 있어도 `unwrap`/`extractList` 유틸에서 최대한 흡수합니다.
- 장소 API가 실패하면 예시 데이터로 채우지 않고 오류 안내와 다시 시도 버튼을 보여 줍니다. 예보가 없는 장소는 `예보 없음`으로 표시합니다.
