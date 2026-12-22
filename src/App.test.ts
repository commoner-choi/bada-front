// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import App from './App.vue'
import { postApi, spotApi, userApi } from './lib/api'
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

it('내 활동을 불러오지 못하면 비어 있다고 하지 않고 다시 시도하게 한다', async () => {
  localStorage.setItem('marinepro-user', JSON.stringify({ id: '1', loggedIn: true, name: '서퍼', email: 'surfer@example.test' }))
  vi.spyOn(userApi, 'me').mockRejectedValue(new Error('network'))
  const favorites = vi.spyOn(userApi, 'favoriteSpots').mockRejectedValue(new Error('network'))
  const posts = vi.spyOn(userApi, 'posts').mockRejectedValue(new Error('network'))
  try {
    mount('/me')
    await vi.waitFor(() => expect(root.textContent).toContain('즐겨찾기를 불러오지 못했습니다.'))
    expect(root.textContent).toContain('작성한 글을 불러오지 못했습니다.')
    expect(root.textContent).not.toContain('아직 즐겨찾기한 스팟이 없습니다.')
    expect(root.textContent).not.toContain('아직 작성한 글이 없습니다.')

    favorites.mockResolvedValue([])
    posts.mockResolvedValue(emptyPage)
    root.querySelectorAll<HTMLButtonElement>('.load-error button').forEach((retry) => retry.click())
    await vi.waitFor(() => expect(root.textContent).toContain('아직 즐겨찾기한 스팟이 없습니다.'))
    await vi.waitFor(() => expect(root.textContent).toContain('아직 작성한 글이 없습니다.'))
  } finally {
    localStorage.clear()
  }
})

it('즐겨찾기 지수는 눌러서 들어간 상세와 같은 시간대의 것을 보여 준다', async () => {
  // 전에는 언제나 첫 예보(오전)의 지수를 보여, 같은 장소가 목록에서는 좋음, 상세에서는 나쁨으로 보였다.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 15) })
  localStorage.setItem('marinepro-user', JSON.stringify({ id: '1', loggedIn: true, name: '서퍼', email: 'surfer@example.test' }))
  vi.spyOn(userApi, 'me').mockRejectedValue(new Error('network'))
  vi.spyOn(userApi, 'posts').mockResolvedValue(emptyPage)
  vi.spyOn(userApi, 'favoriteSpots').mockResolvedValue([{
    spotId: 1, spotName: '욕지도', experience: 'surfing', lat: 34, lng: 128,
    forecasts: [{ timeSlot: '오전', totalIndex: '좋음' }, { timeSlot: '오후', totalIndex: '나쁨' }],
  }])
  try {
    mount('/me')
    await vi.waitFor(() => expect(root.querySelector('.favorite-row .chip')?.textContent).toBe('나쁨'))
  } finally {
    vi.useRealTimers()
    localStorage.clear()
  }
})

describe('글과 댓글 수정', () => {
  const content = '첫째 줄\n둘째 줄'
  const writer = { writerId: 1, nickname: '서퍼' }

  function field(label: string) {
    return root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)
  }

  function type(label: string, value: string) {
    const input = field(label)!
    input.value = value
    input.dispatchEvent(new Event('input'))
  }

  async function press(label: string) {
    const target = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? button(label)
    target!.click()
    await nextTick()
  }

  beforeEach(async () => {
    localStorage.setItem('marinepro-user', JSON.stringify({ id: '1', loggedIn: true, name: '서퍼', email: 'surfer@example.test' }))
    vi.spyOn(userApi, 'me').mockRejectedValue(new Error('network'))
    vi.spyOn(userApi, 'favoriteSpots').mockResolvedValue([])
    vi.spyOn(userApi, 'posts').mockResolvedValue(emptyPage)
    vi.spyOn(window, 'prompt').mockReturnValue(null)
    vi.spyOn(postApi, 'list').mockResolvedValue({
      items: [{ postId: 10, spotId: 1, writer, title: '후기', content, commentCount: 1 }], totalCount: 1, nextCursor: null,
    })
    vi.spyOn(postApi, 'comments').mockResolvedValue([{ commentId: 7, writer, content }])
    mount('/spot/1')
    await vi.waitFor(() => expect(root.querySelector('.post')).not.toBeNull())
  })

  afterEach(() => localStorage.clear())

  it('여러 줄로 쓴 글을 줄바꿈 그대로 고친다', async () => {
    // 전에는 한 줄만 적을 수 있는 브라우저 입력창(window.prompt)으로 고쳐 줄을 나눌 수 없었다.
    const update = vi.spyOn(postApi, 'update').mockImplementation(async (_, body) => ({ postId: 10, spotId: 1, writer, ...body }))
    await press('게시글 수정')
    expect(field('수정할 내용')?.tagName).toBe('TEXTAREA')
    expect(field('수정할 내용')?.value).toBe(content)

    type('수정할 내용', `${content}\n셋째 줄`)
    await press('저장')

    await vi.waitFor(() => expect(root.querySelector('.post > p')?.textContent).toBe(`${content}\n셋째 줄`))
    expect(update).toHaveBeenCalledWith('10', expect.objectContaining({ title: '후기', content: `${content}\n셋째 줄` }))
    expect(field('수정할 내용')).toBeNull()
  })

  it('저장하지 못하면 적은 내용을 그대로 두고, 취소하면 원래 글을 보여 준다', async () => {
    vi.spyOn(postApi, 'update').mockRejectedValue(new Error('network'))
    await press('게시글 수정')
    type('수정할 내용', '새로 적은 내용')
    await press('저장')

    await vi.waitFor(() => expect(root.textContent).toContain('게시글을 수정하지 못했습니다.'))
    expect(field('수정할 내용')?.value).toBe('새로 적은 내용')

    await press('취소')
    expect(root.querySelector('.post > p')?.textContent).toBe(content)
  })

  it('빈 내용은 저장하지 않는다', async () => {
    const update = vi.spyOn(postApi, 'update')
    await press('게시글 수정')
    type('수정할 내용', '  \n ')
    await press('저장')

    expect(update).not.toHaveBeenCalled()
    expect(field('수정할 내용')).not.toBeNull()
  })

  it('여러 줄로 쓴 댓글을 줄바꿈 그대로 고친다', async () => {
    const update = vi.spyOn(postApi, 'updateComment').mockImplementation(async (_, body) => ({ commentId: 7, writer, ...body }))
    await press('댓글 보기 (1)')
    await vi.waitFor(() => expect(root.querySelector('.comment-body p')?.textContent).toBe(content))
    await press('댓글 수정')
    expect(field('수정할 댓글')?.value).toBe(content)

    type('수정할 댓글', `${content}\n셋째 줄`)
    await press('저장')

    await vi.waitFor(() => expect(root.querySelector('.comment-body p')?.textContent).toBe(`${content}\n셋째 줄`))
    expect(update).toHaveBeenCalledWith('7', { content: `${content}\n셋째 줄` })
  })
})
