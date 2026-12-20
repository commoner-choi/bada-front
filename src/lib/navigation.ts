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
