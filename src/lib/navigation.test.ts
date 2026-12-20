import { describe, expect, it } from 'vitest'
import { geoErrorMessage, loginPathFor, pickSearchExperience, safeNextPath, searchPath } from './navigation'
import { mapSearchSummary } from './api'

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

describe('머리글 검색', () => {
  it('보던 체험에서 찾는다. 전에는 늘 바다 여행으로 바뀌었다', () => {
    expect(searchPath('surfing', ' 양양 ')).toBe('/all?exp=surfing&sort=index&q=%EC%96%91%EC%96%91')
  })

  it('빈 검색어면 그 체험의 전체 목록으로 간다', () => {
    expect(searchPath('fishing', '  ')).toBe('/all?exp=fishing&sort=index')
  })
})

describe('위치를 못 가져온 이유', () => {
  it('거부, 실패, 시간 초과를 나눠 알려 준다', () => {
    expect(geoErrorMessage(1)).toContain('위치 권한')
    expect(geoErrorMessage(2)).toContain('위치를 확인하지 못했습니다')
    expect(geoErrorMessage(3)).toContain('시간')
  })
})

describe('검색할 체험 고르기', () => {
  const summary = [{ experience: 'surfing' as const, count: 2 }, { experience: 'fishing' as const, count: 1 }]

  it('보던 체험에 결과가 있으면 그대로 찾는다', () => {
    expect(pickSearchExperience(summary, 'fishing')).toBe('fishing')
  })

  it('보던 체험에 없으면 결과가 가장 많은 체험으로 간다', () => {
    expect(pickSearchExperience(summary, 'travel')).toBe('surfing')
  })

  it('어디에도 없으면 보던 체험에 머문다', () => {
    expect(pickSearchExperience([], 'travel')).toBe('travel')
  })

  it('서버의 체험 이름을 화면 이름으로 바꾸고 모르는 체험은 버린다', () => {
    expect(mapSearchSummary([{ experience: 'seaTravel', count: 3 }, { experience: 'unknown', count: 1 }]))
      .toEqual([{ experience: 'travel', count: 3 }])
  })
})
