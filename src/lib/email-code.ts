/** 이메일로 받는 6자리 인증번호. 가입과 비밀번호 찾기가 같이 쓴다. */
export const CODE_LENGTH = 6

/** 서버가 Retry-After 를 주지 않을 때 기다리는 시간. 서버의 이메일당 한도(1분에 1번)와 같다. */
const DEFAULT_COOLDOWN_SECONDS = 60

/** 메일에서 복사하며 딸려 온 공백이나 글자를 지우고 숫자 6자리만 남긴다. */
export function normalizeCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, CODE_LENGTH)
}

export function codeButtonLabel(sent: boolean, secondsLeft: number): string {
  if (!sent) return '인증번호 받기'
  return secondsLeft > 0 ? `다시 받기 (${secondsLeft}초)` : '다시 받기'
}

/** 너무 자주 요청해 거절됐을 때(429) 다시 받을 수 있기까지의 초. */
export function retryAfterSeconds(error: unknown): number {
  const headers = (error as { response?: { headers?: Record<string, unknown> } } | null)?.response?.headers
  const seconds = Number(headers?.['retry-after'])
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : DEFAULT_COOLDOWN_SECONDS
}
