import { describe, expect, it } from 'vitest'
import { appendById, mapComment, mapPost, spotPostCounts } from './posts'

describe('글 목록 응답 바꾸기', () => {
  it('본문 전체와 사진 전부를 쓴다', () => {
    const post = mapPost({
      postId: 7,
      spotId: 3,
      title: '파도 좋음',
      contentPreview: '앞 120자',
      content: '본문 전체',
      thumbnailUrl: 'https://img.test/a.jpg',
      imageUrls: ['https://img.test/a.jpg', 'https://img.test/b.jpg'],
      writer: { writerId: 9, nickname: '서퍼' },
    }, '0')

    expect(post.content).toBe('본문 전체')
    expect(post.imageUrls).toEqual(['https://img.test/a.jpg', 'https://img.test/b.jpg'])
    expect(post.authorId).toBe('9')
  })

  it('본문이 없는 예전 응답이면 미리보기를 보여 준다', () => {
    expect(mapPost({ postId: 7, contentPreview: '앞 120자' }, '3').content).toBe('앞 120자')
  })

  it('장소 이름을 기억해 목록에 없는 장소의 글에도 이름을 보여 준다', () => {
    expect(mapPost({ postId: 7, spotId: 3, spotName: '인구해변' }, '0').spotName).toBe('인구해변')
  })
})

describe('댓글 응답 바꾸기', () => {
  it('작성자 번호를 기억한다. 닉네임으로 비교하면 닉네임을 바꾼 뒤 내 댓글을 고칠 수 없다', () => {
    expect(mapComment({ commentId: 1, content: '좋아요', writer: { userId: 9, nickname: '서퍼' } }).authorId).toBe('9')
  })
})

describe('장소별 글 수', () => {
  it('서버가 준 글 수를 그대로 쓰고, 화면에 불러온 글을 한 번 더 세지 않는다', () => {
    const spots = [{ id: '3', postCount: 2 }, { id: '4', postCount: 0 }]

    expect(spotPostCounts([spots], {})).toEqual({ '3': 2, '4': 0 })
  })

  it('장소 화면에서 새로 받은 전체 글 수가 있으면 그것을 쓴다', () => {
    const spots = [{ id: '3', postCount: 2 }]

    expect(spotPostCounts([spots], { '3': 3 })).toEqual({ '3': 3 })
  })
})

describe('더 보기로 받은 글 붙이기', () => {
  it('이미 있는 글은 다시 붙이지 않고 순서를 지킨다', () => {
    // 첫 쪽을 쪽 번호로 받은 뒤 새 글이 올라오면, 이어 받은 쪽에 이미 본 글이 섞여 올 수 있다.
    const shown = [{ id: '5' }, { id: '4' }]
    expect(appendById(shown, [{ id: '4' }, { id: '3' }, { id: '2' }]).map((post) => post.id)).toEqual(['5', '4', '3', '2'])
  })
})
