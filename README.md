# 바다모여 화면

[![test](https://github.com/commoner-choi/bada-front/actions/workflows/test.yml/badge.svg)](https://github.com/commoner-choi/bada-front/actions/workflows/test.yml)

**바다에 가기 전에, 하려는 활동에 맞는 장소를 예보로 골라 주는 서비스**의 화면입니다.
지도와 목록에서 체험별 해양 예보를 비교하고, 장소마다 후기를 남길 수 있습니다.

| 체험별 지도와 AI 추천 | 장소 상세와 후기 |
|---|---|
| ![체험별 지도와 AI 추천 카드가 있는 첫 화면](docs/images/dashboard.jpg) | ![예보 지표, 위치, 후기가 있는 장소 상세 화면](docs/images/spot-detail.jpg) |

<sub>화면을 보여 주려고 만든 시연 데이터입니다. 실제 예보나 후기가 아닙니다.</sub>

## 프로젝트와 맡은 일

2명이 만든 팀 프로젝트입니다. **이 화면은 처음에 프론트엔드를 맡은 팀원이 만들었고**, 이 계정의 최민서는 백엔드를 맡았습니다.
프로젝트가 끝난 뒤(2026.12)에는 최민서가 서버와 맞지 않던 부분을 고쳤습니다. 문제를 해결한 과정과 기술을 고른 이유는 백엔드 저장소에 있습니다.

➡️ **[백엔드 저장소: badamoyeo](https://github.com/commoner-choi/badamoyeo)**

## 주요 기능

- **대시보드**: 체험과 날짜를 고르면 지도 마커와 추천 장소를 보여 줍니다.
- **모두 보기**: 체험·지역·검색어로 거르고, 지수순이나 가까운 순으로 봅니다.
- **장소 상세**: 오전·오후 예보 지표, 위치, 즐겨찾기, 후기를 봅니다.
- **커뮤니티**: 글과 사진, 댓글, 좋아요를 남깁니다.
- **로그인**: 이메일 인증번호로 가입하고, Google·Naver·Kakao로도 로그인합니다.
- **AI 챗봇**: 조건을 말하면 예보에 맞는 장소를 알려 줍니다.

동작과 그렇게 만든 이유는 [화면 기능 자세히](docs/features.md)에 있습니다.

## 프로젝트가 끝난 뒤 고친 것

| 문제 | 고친 내용 | 코드 |
|---|---|---|
| 서버가 잠깐 고장 나거나 인터넷이 끊겨도 로그아웃됐습니다. | 서버가 로그인을 거절할 때만 끝냅니다. | `isLoginRejected` ([api.ts](src/lib/api.ts)) |
| 5MB가 넘는 휴대폰 사진을 올릴 수 없었습니다. | 올리기 전에 기기에서 줄입니다. 9.6MB 사진이 1.5MB가 됐습니다(사진 한 장으로 측정). | [image-files.ts](src/lib/image-files.ts) |
| 글 50개를 보려고 요청을 51번 보냈습니다. | 목록 요청 한 번으로 본문과 사진까지 받습니다. | [posts.ts](src/lib/posts.ts) |
| 예보가 없는 값을 0이나 다른 시간대 값으로 채웠습니다. | 없으면 `-`나 `예보 없음`으로 보여 줍니다. | [marine-data.ts](src/lib/marine-data.ts) |
| 글을 한 줄짜리 입력창으로 고쳐 줄을 나눌 수 없었습니다. | 그 자리에서 여러 줄로 고치고, 저장하지 못해도 적은 내용이 남습니다. | [App.vue](src/App.vue) |

## 실행

Vue 3, Vite, TypeScript, Axios, Leaflet을 씁니다. 백엔드를 먼저 띄운 뒤 실행합니다.

```bash
npm install
```

```bash
npm run dev
```

백엔드 주소가 `http://localhost:8080`이 아니면 `.env`에 적습니다. 백엔드가 `/api` 같은 앞 주소를 쓰면 그것까지 넣습니다.

```bash
VITE_API_BASE_URL=http://localhost:8080
```

## 테스트

```bash
npm test
```

vitest로 돌리고, 화면을 눌러 보는 테스트는 가짜 브라우저(jsdom)를 씁니다. GitHub Actions가 PR과 `master` push마다 테스트와 `npm run build`를 실행합니다.

## 로그인과 토큰

`accessToken`은 `localStorage`에 저장하고, 로그인을 유지하는 `refreshToken`은 서버가 HttpOnly 쿠키로 줍니다.

요청 흐름:

1. 일반 API 요청 시 accessToken을 `Authorization: Bearer ...` 헤더에 첨부합니다.
2. 응답이 401이면 `/auth/refresh`를 호출합니다. 단, `/auth/*` 요청의 401(틀린 비밀번호 등)은 갱신하지 않습니다.
   갱신하면 남아 있던 쿠키의 이전 계정 토큰이 저장되기 때문입니다.
3. refresh 성공 시 새 accessToken을 저장하고 실패했던 요청을 한 번 재시도합니다.
4. 서버가 refresh 를 거절하면 accessToken을 지우고 화면의 로그인 상태(사용자 정보, 즐겨찾기, 작성 중인 댓글,
   챗봇 대화)를 모두 비웁니다. 로그인 없이 볼 수 있는 요청은 토큰 없이 한 번 더 보내 화면을 그대로 보여 줍니다.
   서버가 고장 났거나(5xx) 인터넷이 끊긴 실패는 로그인을 끝내지 않습니다. `400`·`401`·`403`으로 거절할 때만 끝냅니다(`isLoginRejected`).
5. 로그인 화면은 `?next=` 로 보던 화면을 기억했다가 로그인 뒤 그곳으로 돌아갑니다. 이 사이트 안의 경로만 받습니다.

동시에 여러 요청이 401을 받아도 refresh 요청은 하나만 실행되도록 공유 Promise로 처리합니다.

## API 연동

API 클라이언트는 [src/lib/api.ts](src/lib/api.ts)에 모여 있습니다.

- `apiClient`: Axios 인스턴스
- `authApi`: 가입·비밀번호 찾기 인증번호 요청, 회원가입, 비밀번호 재설정, 로그인, 로그아웃, 토큰 갱신, OAuth URL 생성
- `userApi`: 내 정보, 프로필 수정, 이미지 업로드, 내 게시글/즐겨찾기 조회
- `spotApi`: 대시보드, 마커, 스팟 목록/상세, 즐겨찾기
- `postApi`: 게시글, 이미지, 댓글, 좋아요

백엔드 API 명세는 [postman_collection.json](postman_collection.json)을 참고합니다.

## 파일 구조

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
