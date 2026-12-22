import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient, authApi, getAccessToken, httpStatusOf, nextCursorOf, normalizeSpot, onSessionExpired, setAccessToken, userApi } from './api'

type Reply = { status: number; data?: unknown }

/** 서버 대신 주소별로 정한 답을 돌려주고, 받은 요청을 순서대로 남긴다. */
function fakeServer(routes: Record<string, () => Reply>) {
  const calls: string[] = []
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const key = `${config.method?.toUpperCase()} ${config.url}`
    calls.push(key)
    const reply = routes[key]?.() ?? { status: 404, data: { message: 'not found' } }
    const response = { data: reply.data ?? {}, status: reply.status, statusText: '', headers: {}, config } as AxiosResponse
    if (reply.status >= 400) {
      throw new AxiosError('fail', String(reply.status), config, null, response)
    }
    return response
  }
  return calls
}

describe('토큰 갱신', () => {
  beforeEach(() => {
    localStorage.clear()
    onSessionExpired(() => {})
  })

  it('로그인에서 비밀번호가 틀리면 토큰을 갱신하지 않는다', async () => {
    // 갱신하면 남아 있던 쿠키의 이전 계정 토큰이 저장돼, 다시 열었을 때 그 계정으로 로그인된다.
    setAccessToken('previous-account-token')
    const calls = fakeServer({
      'POST /auth/login': () => ({ status: 401, data: { message: '이메일 또는 비밀번호가 올바르지 않습니다.' } }),
      'POST /auth/refresh': () => ({ status: 200, data: { accessToken: 'previous-account-new', user: {} } }),
    })

    await expect(authApi.login({ email: 'a@example.test', password: 'wrong' })).rejects.toBeInstanceOf(AxiosError)

    expect(calls).toEqual(['POST /auth/login'])
  })

  it('갱신마저 실패하면 로그인이 끝났다고 알린다', async () => {
    setAccessToken('expired-token')
    fakeServer({
      'GET /users/me': () => ({ status: 401, data: { message: '로그인이 만료되었습니다.' } }),
      'POST /auth/refresh': () => ({ status: 401, data: { message: '로그인이 필요합니다.' } }),
    })
    const expired = vi.fn()
    onSessionExpired(expired)

    await expect(userApi.me()).rejects.toBeInstanceOf(AxiosError)

    expect(expired).toHaveBeenCalledTimes(1)
    expect(getAccessToken()).toBeNull()
  })

  it('서버가 로그인을 끊은 까닭을 알려 주면 그 말을 넘긴다', async () => {
    // 복사된 로그인 유지 토큰이 쓰여 서버가 로그인을 끊으면, "만료"가 아니라 그 까닭을 보여 줘야 사용자가 놀라지 않는다.
    setAccessToken('expired-token')
    fakeServer({
      'GET /users/me': () => ({ status: 401, data: { message: '로그인이 만료되었습니다.' } }),
      'POST /auth/refresh': () => ({ status: 401, data: { message: '보안을 위해 로그아웃했습니다. 다시 로그인해 주세요.' } }),
    })
    const expired = vi.fn()
    onSessionExpired(expired)

    await expect(userApi.me()).rejects.toBeInstanceOf(AxiosError)

    expect(expired).toHaveBeenCalledWith('보안을 위해 로그아웃했습니다. 다시 로그인해 주세요.')
  })

  it('갱신에 실패해도 로그인 없이 볼 수 있는 화면은 토큰 없이 다시 받아 보여 준다', async () => {
    setAccessToken('revoked-token')
    const sentTokens: (string | undefined)[] = []
    fakeServer({
      'GET /dashboard': () => (sentTokens.length === 1 ? { status: 401 } : { status: 200, data: [] }),
      'POST /auth/refresh': () => ({ status: 401 }),
    })
    const answer = apiClient.defaults.adapter as (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>
    apiClient.defaults.adapter = (config: InternalAxiosRequestConfig) => {
      if (config.url === '/dashboard') sentTokens.push(config.headers.Authorization as string | undefined)
      return answer(config)
    }

    await expect(apiClient.get('/dashboard')).resolves.toMatchObject({ status: 200 })

    expect(sentTokens).toEqual(['Bearer revoked-token', undefined])
  })

  it('갱신 요청이 서버에 닿지 못하면 로그인을 끝내지 않는다', async () => {
    setAccessToken('expired-token')
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/refresh') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
      throw new AxiosError('fail', '401', config, null, { data: {}, status: 401, statusText: '', headers: {}, config } as AxiosResponse)
    }
    const expired = vi.fn()
    onSessionExpired(expired)

    await expect(userApi.me()).rejects.toBeInstanceOf(AxiosError)

    expect(expired).not.toHaveBeenCalled()
    expect(getAccessToken()).toBe('expired-token')
  })

  it('갱신이 서버 오류로 실패하면 로그인을 끝내지 않고 그 오류를 알린다', async () => {
    setAccessToken('expired-token')
    fakeServer({
      'GET /users/me': () => ({ status: 401 }),
      'POST /auth/refresh': () => ({ status: 500, data: { message: '일시적인 문제가 생겼습니다.' } }),
    })
    const expired = vi.fn()
    onSessionExpired(expired)

    await expect(userApi.me()).rejects.toMatchObject({ response: { status: 500 } })

    expect(expired).not.toHaveBeenCalled()
    expect(getAccessToken()).toBe('expired-token')
  })

  it('로그인 유지 쿠키가 없어 갱신이 400 이면 로그인을 끝낸다', async () => {
    setAccessToken('expired-token')
    fakeServer({
      'GET /users/me': () => ({ status: 401 }),
      'POST /auth/refresh': () => ({ status: 400, data: { message: '로그인이 필요합니다.' } }),
    })
    const expired = vi.fn()
    onSessionExpired(expired)

    await expect(userApi.me()).rejects.toBeInstanceOf(AxiosError)

    expect(expired).toHaveBeenCalledOnce()
    expect(getAccessToken()).toBeNull()
  })

  it('갱신에 성공하면 새 토큰으로 한 번 다시 보낸다', async () => {
    setAccessToken('expired-token')
    let meCalls = 0
    const calls = fakeServer({
      'GET /users/me': () => (++meCalls === 1
        ? { status: 401 }
        : { status: 200, data: { email: 'a@example.test', nickname: '서퍼' } }),
      'POST /auth/refresh': () => ({ status: 200, data: { accessToken: 'fresh-token', user: {} } }),
    })

    await expect(userApi.me()).resolves.toMatchObject({ nickname: '서퍼' })

    expect(calls).toEqual(['GET /users/me', 'POST /auth/refresh', 'GET /users/me'])
    expect(getAccessToken()).toBe('fresh-token')
  })
})

describe('httpStatusOf', () => {
  it('서버가 돌려준 상태 코드를 읽는다', () => {
    // 소셜 계정 탈퇴가 403 이면 화면은 '다시 로그인' 버튼을 보여 준다.
    expect(httpStatusOf({ response: { status: 403 } })).toBe(403)
  })

  it('응답이 없는 오류(네트워크 끊김 등)는 undefined 다', () => {
    expect(httpStatusOf(new Error('Network Error'))).toBeUndefined()
    expect(httpStatusOf(null)).toBeUndefined()
  })
})

describe('nextCursorOf', () => {
  it('더 받을 글이 있을 때만 위치를 돌려준다', () => {
    expect(nextCursorOf({ items: [], nextCursor: 'abc' })).toBe('abc')
    expect(nextCursorOf({ items: [], nextCursor: null })).toBeNull()
    expect(nextCursorOf([])).toBeNull()
  })
})

describe('바다 낚시의 어종별 예보', () => {
  it('고른 시간대에서 지수가 가장 좋은 어종의 수치와 전체 대상어를 보여 준다', () => {
    const spot = normalizeSpot({
      spotId: 1,
      experience: 'fishing',
      forecasts: [
        { timeSlot: '오전', totalIndex: '매우좋음', metrics: { targetFish: '돌돔' } },
        { timeSlot: '오후', totalIndex: '나쁨', metrics: { targetFish: '감성돔', waveHeightMax: 1.1 } },
        { timeSlot: '오후', totalIndex: '좋음', metrics: { targetFish: '농어', waterTemperatureMax: 24 } },
        { timeSlot: '오후', totalIndex: '좋음', metrics: { targetFish: '참돔', waterTemperatureMax: 26 } },
        { timeSlot: '오후', totalIndex: '보통', metrics: { targetFish: '우럭', waterTemperatureMax: 21 } },
      ],
    }, undefined, '오후')

    expect(spot).toMatchObject({
      predcNoonSeCd: '오후',
      totalIndex: '좋음',
      maxWtem: 24,
      maxWvhgt: null,
      seafsTgfshNm: '감성돔, 농어, 참돔, 우럭',
    })
  })

  it.each([undefined, '오전'] as const)('고른 시간대(%s)가 없으면 첫 예보의 시간대에서 가장 좋은 지수를 쓴다', (timeSlot) => {
    const spot = normalizeSpot({
      spotId: 1,
      experience: 'fishing',
      forecasts: [
        { timeSlot: '일', totalIndex: '보통', metrics: { targetFish: '감성돔' } },
        { timeSlot: '일', totalIndex: '좋음', metrics: { targetFish: '우럭' } },
        { timeSlot: '오후', totalIndex: '매우좋음', metrics: { targetFish: '참돔' } },
      ],
    }, undefined, timeSlot)

    expect(spot).toMatchObject({ predcNoonSeCd: '일', totalIndex: '좋음', seafsTgfshNm: '감성돔, 우럭' })
  })
})
