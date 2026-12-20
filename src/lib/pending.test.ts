import { describe, expect, it } from 'vitest'
import { runOnce } from './pending'

describe('같은 요청 두 번 보내지 않기', () => {
  it('처리 중에 다시 누르면 보내지 않는다', async () => {
    const pending = new Set<string>()
    let calls = 0
    let finish: () => void = () => {}
    const work = () => new Promise<void>((resolve) => { calls++; finish = resolve })

    const first = runOnce(pending, 'post', work)
    const second = runOnce(pending, 'post', work)
    expect(pending.has('post')).toBe(true)
    finish()
    await first
    await second

    expect(calls).toBe(1)
    expect(pending.has('post')).toBe(false)
  })

  it('실패해도 다시 누를 수 있다', async () => {
    const pending = new Set<string>()

    await expect(runOnce(pending, 'post', () => Promise.reject(new Error('fail')))).rejects.toThrow('fail')

    expect(pending.has('post')).toBe(false)
  })

  it('다른 글의 요청은 막지 않는다', async () => {
    const pending = new Set<string>(['comment:1'])
    let ran = false

    await runOnce(pending, 'comment:2', async () => { ran = true })

    expect(ran).toBe(true)
  })
})
