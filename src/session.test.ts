// @vitest-environment jsdom

import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import App from './App.vue'
import { apiClient, getAccessToken, setAccessToken, spotApi } from './lib/api'

vi.mock('./components/LeafletMap.vue', () => ({ default: { render: () => null } }))

const originalAdapter = apiClient.defaults.adapter
let app: ReturnType<typeof createApp>
let root: HTMLDivElement
let calls: string[]

/** 내 정보는 토큰이 만료돼 401 이고, 토큰 갱신은 정한 상태로 실패한다. 상태가 없으면 서버에 닿지 못한 것이다. */
function failRefreshWith(refreshStatus?: number) {
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    calls.push(String(config.url))
    const status = config.url === '/auth/refresh' ? refreshStatus : 401
    if (!status) throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    throw new AxiosError('fail', String(status), config, null, { data: {}, status, statusText: '', headers: {}, config } as AxiosResponse)
  }
}

async function openApp() {
  root = document.createElement('div')
  document.body.append(root)
  app = createApp(App)
  app.mount(root)
  await vi.waitFor(() => expect(calls).toContain('/auth/refresh'))
  // 갱신 실패를 처리하는 뒤따르는 작업까지 끝낸다.
  await new Promise((resolve) => setTimeout(resolve, 20))
}

function savedLogin() {
  return JSON.parse(localStorage.getItem('marinepro-user') ?? 'null')?.loggedIn ?? false
}

beforeEach(() => {
  calls = []
  localStorage.clear()
  localStorage.setItem('marinepro-user', JSON.stringify({ id: '1', loggedIn: true, name: '서퍼', email: 'surfer@example.test' }))
  history.replaceState(null, '', '/')
  vi.spyOn(spotApi, 'dashboard').mockResolvedValue([])
  vi.spyOn(spotApi, 'markers').mockResolvedValue([])
  vi.spyOn(spotApi, 'list').mockResolvedValue([])
})

afterEach(() => {
  app?.unmount()
  root?.remove()
  apiClient.defaults.adapter = originalAdapter
  vi.restoreAllMocks()
})

describe('앱을 열 때 토큰을 갱신하지 못하면', () => {
  it.each([
    ['서버 오류', 500],
    ['서버에 닿지 못함', undefined],
  ])('%s: 만료된 토큰이 있어도 로그인을 지킨다', async (_, status) => {
    setAccessToken('expired-token')
    failRefreshWith(status)

    await openApp()

    expect(savedLogin()).toBe(true)
    expect(getAccessToken()).toBe('expired-token')
  })

  it.each([
    ['서버 오류', 500],
    ['서버에 닿지 못함', undefined],
  ])('%s: 토큰이 없어도 로그인을 지킨다', async (_, status) => {
    failRefreshWith(status)

    await openApp()

    expect(savedLogin()).toBe(true)
  })

  it.each([
    ['만료된 토큰이 있을 때', 'expired-token'],
    ['토큰이 없을 때', undefined],
  ])('서버가 거절하면 로그아웃한다: %s', async (_, token) => {
    setAccessToken(token)
    failRefreshWith(401)

    await openApp()

    expect(savedLogin()).toBe(false)
    expect(getAccessToken()).toBeNull()
  })
})
