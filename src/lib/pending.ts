/**
 * 같은 key 의 요청이 끝나기 전에는 다시 보내지 않는다.
 * 느린 망에서 글쓰기·댓글·삭제를 두 번 누르면 글이 두 개 생기거나 두 번째 삭제가 실패로 보였다.
 * pending 을 reactive Set 으로 넘기면 버튼의 disabled 에도 쓸 수 있다.
 */
export async function runOnce<T>(pending: Set<string>, key: string, work: () => Promise<T>): Promise<T | undefined> {
  if (pending.has(key)) return undefined
  pending.add(key)
  try {
    return await work()
  } finally {
    pending.delete(key)
  }
}
