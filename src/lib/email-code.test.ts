import { describe, expect, it } from 'vitest'
import { codeButtonLabel, normalizeCode, retryAfterSeconds } from './email-code'

describe('이메일 인증번호 입력', () => {
  it('붙여 넣은 번호에서 숫자 6자리만 남긴다', () => {
    expect(normalizeCode(' 123 456 ')).toBe('123456')
    expect(normalizeCode('인증번호: 987654입니다')).toBe('987654')
    expect(normalizeCode('12345678')).toBe('123456')
  })

  it('다시 받을 수 있을 때까지 남은 초를 버튼에 보여 준다', () => {
    expect(codeButtonLabel(false, 0)).toBe('인증번호 받기')
    expect(codeButtonLabel(true, 42)).toBe('다시 받기 (42초)')
    expect(codeButtonLabel(true, 0)).toBe('다시 받기')
  })
})

describe('인증번호를 너무 자주 받으려 할 때', () => {
  it('서버가 알려 준 Retry-After 만큼 기다린다', () => {
    expect(retryAfterSeconds({ response: { status: 429, headers: { 'retry-after': '37' } } })).toBe(37)
  })

  it('알려 주지 않았거나 다른 오류면 기본 1분을 기다린다', () => {
    expect(retryAfterSeconds({ response: { status: 429, headers: {} } })).toBe(60)
    expect(retryAfterSeconds(new Error('network'))).toBe(60)
    expect(retryAfterSeconds({ response: { status: 429, headers: { 'retry-after': 'soon' } } })).toBe(60)
  })
})
