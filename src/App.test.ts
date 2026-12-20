// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import App from './App.vue'
import { postApi, spotApi } from './lib/api'
import { getDateOptions } from './lib/date-utils'

vi.mock('./components/LeafletMap.vue', () => ({ default: { render: () => null } }))

const emptyPage = { items: [], totalCount: 0, nextCursor: null }
const previousPage = { items: [{ postId: 10, title: '이전에 받은 게시글' }], totalCount: 2, nextCursor: 'next' }
let app: ReturnType<typeof createApp>
let root: HTMLDivElement

function mount(path: string) {
  history.replaceState(null, '', path)
  root = document.createElement('div')
  document.body.append(root)
  app = createApp(App)
  app.mount(root)
}

async function visit(path: string) {
  history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  await nextTick()
}

function button(label: string) {
  return [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)
}

beforeEach(() => {
  vi.spyOn(spotApi, 'dashboard').mockResolvedValue([])
  vi.spyOn(spotApi, 'markers').mockResolvedValue([])
  vi.spyOn(spotApi, 'list').mockResolvedValue([])
  vi.spyOn(spotApi, 'detail').mockImplementation(async (id) => ({
    spotId: id, spotName: `장소 ${id}`, experience: 'surfing', lat: 36, lng: 129,
  }))
})

afterEach(() => {
  app?.unmount()
  root?.remove()
  vi.restoreAllMocks()
})

describe('장소 상세의 게시글 목록', () => {
  it('재조회에 실패하면 이전 글과 빈 목록 안내를 숨기고 같은 장소를 다시 조회한다', async () => {
    const retry = Promise.withResolvers<typeof emptyPage>()
    const list = vi.spyOn(postApi, 'list')
      .mockResolvedValueOnce(previousPage)
      .mockRejectedValueOnce(new Error('network'))
      .mockReturnValueOnce(retry.promise)
    mount('/spot/1')
    await vi.waitFor(() => expect(root.querySelector('.community')?.textContent).toContain('이전에 받은 게시글'))

    await visit('/')
    await visit('/spot/1')
    const community = root.querySelector('.community')
    await vi.waitFor(() => expect(community?.textContent).toContain('게시글을 불러오지 못했습니다.'))
    expect(community?.textContent).not.toContain('이전에 받은 게시글')
    expect(community?.textContent).not.toContain('아직 게시글이 없습니다.')
    expect(community?.textContent).not.toContain('글 더 보기')

    button('다시 시도')!.click()
    await nextTick()
    expect(list).toHaveBeenLastCalledWith('1')
    expect(button('불러오는 중...')?.disabled).toBe(true)
    retry.resolve(emptyPage)
    await vi.waitFor(() => expect(community?.textContent).toContain('아직 게시글이 없습니다.'))
    expect(community?.textContent).not.toContain('게시글을 불러오지 못했습니다.')
  })

  it('새 장소에서 이전 오류를 지우고 늦게 도착한 응답이 재방문한 장소를 덮지 않게 한다', async () => {
    const delayed = Promise.withResolvers<typeof previousPage>()
    const nextSpot = Promise.withResolvers<typeof emptyPage>()
    vi.spyOn(postApi, 'list')
      .mockRejectedValueOnce(new Error('network'))
      .mockReturnValueOnce(delayed.promise)
      .mockReturnValueOnce(nextSpot.promise)
      .mockResolvedValueOnce(emptyPage)
    mount('/spot/1')
    await vi.waitFor(() => expect(button('다시 시도')).toBeDefined())
    button('다시 시도')!.click()

    await visit('/spot/2')
    await vi.waitFor(() => expect(root.querySelector('.detail-head h1')?.textContent).toBe('장소 2'))
    expect(root.querySelector('.community')?.textContent).toContain('게시글을 불러오는 중입니다.')
    expect(root.querySelector('.community')?.textContent).not.toContain('게시글을 불러오지 못했습니다.')
    nextSpot.resolve(emptyPage)
    await vi.waitFor(() => expect(root.textContent).toContain('아직 게시글이 없습니다.'))

    await visit('/spot/1')
    await vi.waitFor(() => expect(root.textContent).toContain('아직 게시글이 없습니다.'))
    delayed.resolve(previousPage)
    await delayed.promise
    await nextTick()
    expect(root.textContent).toContain('아직 게시글이 없습니다.')
    expect(root.textContent).not.toContain('이전에 받은 게시글')
  })
})

it('대시보드에서 고른 예보 날짜를 상세 요청과 화면에 함께 사용한다', async () => {
  vi.spyOn(postApi, 'list').mockResolvedValue(emptyPage)
  const tomorrow = getDateOptions()[1].value
  mount('/')
  root.querySelector<HTMLButtonElement>('.date-trigger')!.click()
  await nextTick()
  button('내일')!.click()
  await visit('/spot/1')
  await vi.waitFor(() => {
    expect(spotApi.detail).toHaveBeenCalledWith('1', tomorrow)
    const time = root.querySelector('.detail-head time')
    expect(time?.getAttribute('datetime')).toBe(tomorrow)
    expect(time?.textContent).toBe(tomorrow)
  })
})
