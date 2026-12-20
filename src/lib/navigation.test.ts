import { describe, expect, it } from 'vitest'
import { loginPathFor, safeNextPath } from './navigation'

describe('로그인 뒤 돌아갈 곳', () => {
  it('보던 화면의 주소를 그대로 돌려준다', () => {
    expect(safeNextPath('/spot/12?date=2026-12-21')).toBe('/spot/12?date=2026-12-21')
  })

  it('다른 사이트나 로그인 화면으로는 보내지 않는다', () => {
    // //evil.example 은 브라우저가 다른 사이트 주소로 읽는다.
    for (const unsafe of [null, '', 'https://evil.example', '//evil.example', '/auth', '/auth?next=/me', '/oauth/callback']) {
      expect(safeNextPath(unsafe)).toBe('/')
    }
  })

  it('지금 보던 화면을 기억한 로그인 주소를 만든다', () => {
    expect(loginPathFor('/spot/12?date=2026-12-21')).toBe('/auth?next=%2Fspot%2F12%3Fdate%3D2026-12-21')
    expect(loginPathFor('/')).toBe('/auth')
    expect(loginPathFor('/auth')).toBe('/auth')
  })
})
