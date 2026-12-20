import { describe, expect, it } from 'vitest'
import { checkImageFiles, fitWithin } from './image-files'

const MB = 1024 * 1024
const file = (name: string, type: string, size = 100) => new File([new Uint8Array(size)], name, { type })

describe('올리기 전에 사진 확인', () => {
  it('서버가 받는 사진만 고른다. 아이폰 HEIC 는 서버가 거절하므로 미리 알린다', () => {
    const result = checkImageFiles([file('a.jpg', 'image/jpeg'), file('IMG_1.HEIC', 'image/heic')], { maxCount: 5 })

    expect(result.accepted.map((f) => f.name)).toEqual(['a.jpg'])
    expect(result.problems).toEqual(['IMG_1.HEIC: jpg, png, gif, webp 사진만 올릴 수 있습니다.'])
  })

  it('휴대폰으로 찍은 5MB 넘는 사진도 고른다. 올리기 전에 줄인다', () => {
    const result = checkImageFiles([file('IMG_2041.jpg', 'image/jpeg', 12.4 * MB), file('big.png', 'image/png', 6.2 * MB)], { maxCount: 5 })

    expect(result.accepted.map((f) => f.name)).toEqual(['IMG_2041.jpg', 'big.png'])
    expect(result.problems).toEqual([])
  })

  it('GIF 는 줄이면 움직임이 사라져 5MB 를 넘으면 뺀다', () => {
    const result = checkImageFiles([file('wave.gif', 'image/gif', 6.2 * MB)], { maxCount: 5 })

    expect(result.accepted).toEqual([])
    expect(result.problems).toEqual(['wave.gif: 6.2MB 입니다. GIF 는 5MB 이하만 올릴 수 있습니다.'])
  })

  it('휴대폰이 열기 어려울 만큼 큰 파일은 줄이지 않고 뺀다', () => {
    const result = checkImageFiles([file('raw.jpg', 'image/jpeg', 45 * MB)], { maxCount: 5 })

    expect(result.accepted).toEqual([])
    expect(result.problems).toEqual(['raw.jpg: 45.0MB 입니다. 40MB 이하 사진만 올릴 수 있습니다.'])
  })

  it('장 수를 넘으면 앞의 사진만 고르고 말없이 버리지 않는다', () => {
    const files = Array.from({ length: 6 }, (_, i) => file(`${i}.webp`, 'image/webp'))

    const result = checkImageFiles(files, { maxCount: 5 })

    expect(result.accepted).toHaveLength(5)
    expect(result.problems).toEqual(['사진은 5장까지 올릴 수 있어 앞의 5장만 골랐습니다.'])
  })

  it('형식 정보가 없으면 확장자로 판단한다', () => {
    expect(checkImageFiles([file('photo.JPEG', '')], { maxCount: 1 }).accepted).toHaveLength(1)
  })
})

describe('올리기 전에 줄일 크기', () => {
  it('긴 변을 2048 로 맞추고 비율을 지킨다', () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 })
    expect(fitWithin(3000, 4000, 2048)).toEqual({ width: 1536, height: 2048 })
  })

  it('이미 작으면 키우지 않는다', () => {
    expect(fitWithin(1200, 800, 2048)).toEqual({ width: 1200, height: 800 })
  })
})
