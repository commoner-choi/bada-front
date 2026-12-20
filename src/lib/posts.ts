import { API_BASE_URL, type ApiComment, type ApiPost } from './api'

export type CommunityPost = {
  id: string
  spotId: string
  spotName?: string
  title: string
  content: string
  imageUrl: string | null
  imageUrls: string[]
  createdAt: string
  author: string
  authorId?: string
  likeCount: number
  liked: boolean
  commentCount: number
  comments: CommunityComment[]
  commentsLoading?: boolean
}

export type CommunityComment = {
  id: string
  content: string
  createdAt: string
  author: string
  authorId?: string
}

export function mapPost(post: ApiPost, fallbackSpotId: string): CommunityPost {
  const imageUrls = normalizePostImageUrls(post)
  const writer = post.writer ?? post.user
  const authorId = post.writer?.writerId ?? writer?.userId
  return {
    id: String(post.postId ?? post.id ?? crypto.randomUUID()),
    spotId: String(post.spotId ?? fallbackSpotId),
    spotName: post.spotName ?? undefined,
    title: post.title ?? '제목 없음',
    // 목록 응답이 본문 전체를 주지 않던 서버에서는 미리보기라도 보여 준다.
    content: post.content ?? post.contentPreview ?? '',
    imageUrl: imageUrls[0] ?? null,
    imageUrls,
    createdAt: post.createdAt ?? new Date().toISOString(),
    author: post.author ?? post.nickname ?? writer?.nickname ?? '익명',
    authorId: authorId != null ? String(authorId) : undefined,
    likeCount: post.likeCount ?? 0,
    liked: post.liked ?? false,
    commentCount: post.commentCount ?? post.comments?.length ?? 0,
    comments: post.comments?.map(mapComment) ?? [],
  }
}

export function mapComment(comment: ApiComment): CommunityComment {
  const writer = comment.writer ?? comment.user
  const authorId = comment.writer?.writerId ?? writer?.userId
  return {
    id: String(comment.commentId ?? comment.id ?? crypto.randomUUID()),
    content: comment.content,
    createdAt: comment.createdAt ?? new Date().toISOString(),
    author: comment.author ?? comment.nickname ?? writer?.nickname ?? '익명',
    authorId: authorId != null ? String(authorId) : undefined,
  }
}

/**
 * 장소별 글 수. 서버가 장소 목록에 준 postCount 를 쓰고, 장소 화면에서 글 목록을 받으며 알게 된
 * 전체 글 수(loadedTotals)가 있으면 그것이 더 새것이므로 덮어쓴다.
 * 전에는 화면에 불러 둔 글을 서버 글 수에 다시 더해 글 수가 두 배로 보였다.
 */
export function spotPostCounts(
  spotLists: { id: string; postCount?: number | null }[][],
  loadedTotals: Record<string, number>,
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const spots of spotLists) {
    for (const spot of spots) {
      if (spot.postCount != null) counts[spot.id] = spot.postCount
    }
  }
  return { ...counts, ...loadedTotals }
}

function normalizePostImageUrls(post: ApiPost) {
  const raw = post as Record<string, unknown>
  const sources = [raw.imageUrls, raw.images, raw.postImages, raw.imageUrl, raw.thumbnailUrl]
  const urls = sources.flatMap(extractImageUrls)
  return [...new Set(urls)]
}

function extractImageUrls(value: unknown): string[] {
  if (!value) return []
  if (typeof value === 'string') {
    const normalized = normalizeImageUrl(value)
    return normalized ? [normalized] : []
  }
  if (Array.isArray(value)) return value.flatMap(extractImageUrls)
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return extractImageUrls(obj.imageUrl ?? obj.url ?? obj.path ?? obj.src)
  }
  return []
}

export function normalizeImageUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed
  return new URL(trimmed, API_BASE_URL).href
}

/** 이어 받은 글을 뒤에 붙인다. 이미 보여 준 글은 다시 붙이지 않는다. */
export function appendById<T extends { id: string }>(shown: T[], more: T[]): T[] {
  const ids = new Set(shown.map((post) => post.id))
  return [...shown, ...more.filter((post) => !ids.has(post.id))]
}
