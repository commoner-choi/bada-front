/** 로그인 화면 자신과 소셜 로그인 콜백으로 돌아가면 다시 로그인 화면이 열린다. */
const LOGIN_PATHS = ['/auth', '/oauth/callback']

function isLoginPath(path: string) {
  return LOGIN_PATHS.some((loginPath) => path === loginPath || path.startsWith(`${loginPath}?`) || path.startsWith(`${loginPath}/`))
}

/** 로그인 뒤 돌아갈 주소. 이 사이트 안의 경로만 받는다. "//" 로 시작하면 브라우저는 다른 사이트로 읽는다. */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\') || isLoginPath(raw)) return '/'
  return raw
}

/** 지금 보던 화면을 next 로 기억한 로그인 주소 */
export function loginPathFor(currentPath: string): string {
  const next = safeNextPath(currentPath)
  return next === '/' ? '/auth' : `/auth?next=${encodeURIComponent(next)}`
}

/** 머리글 검색 결과 주소. 보던 체험에서 찾는다. */
export function searchPath(experience: string, query: string): string {
  const params = new URLSearchParams({ exp: experience, sort: 'index' })
  const keyword = query.trim()
  if (keyword) params.set('q', keyword)
  return `/all?${params.toString()}`
}

/** GeolocationPositionError.code 별 안내. 1 거부, 2 확인 실패, 3 시간 초과 */
export function geoErrorMessage(code: number): string {
  if (code === 1) return '위치 권한이 꺼져 있습니다. 브라우저 설정에서 이 사이트의 위치 권한을 허용해 주세요.'
  if (code === 3) return '위치를 확인하는 데 시간이 너무 오래 걸렸습니다. 잠시 후 다시 시도해 주세요.'
  return '위치를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

export type ExperienceCount<E extends string = string> = { experience: E; count: number }

/**
 * 머리글 검색이 갈 체험. 목록 검색은 체험 하나 안에서만 찾으므로, 보던 체험에 결과가 없으면
 * 결과가 가장 많은 체험으로 간다(summary 는 서버가 많은 순으로 준다).
 */
export function pickSearchExperience<E extends string>(summary: ExperienceCount<E>[], current: E): E {
  if (summary.some((row) => row.experience === current && row.count > 0)) return current
  return summary.find((row) => row.count > 0)?.experience ?? current
}
