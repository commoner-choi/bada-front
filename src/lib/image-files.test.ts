import { describe, expect, it } from 'vitest'
import { checkImageFiles } from './image-files'

const MB = 1024 * 1024
const file = (name: string, type: string, size = 100) => new File([new Uint8Array(size)], name, { type })

describe('올리기 전에 사진 확인', () => {
  it('서버가 받는 사진만 고른다. 아이폰 HEIC 는 서버가 거절하므로 미리 알린다', () => {
    const result = checkImageFiles([file('a.jpg', 'image/jpeg'), file('IMG_1.HEIC', 'image/heic')], { maxCount: 5 })

    expect(result.accepted.map((f) => f.name)).toEqual(['a.jpg'])
    expect(result.problems).toEqual(['IMG_1.HEIC: jpg, png, gif, webp 사진만 올릴 수 있습니다.'])
  })

  it('5MB 가 넘는 사진은 빼고 크기를 알려 준다', () => {
    const result = checkImageFiles([file('big.png', 'image/png', 6.2 * MB)], { maxCount: 5 })

    expect(result.accepted).toEqual([])
    expect(result.problems).toEqual(['big.png: 6.2MB 입니다. 5MB 이하 사진만 올릴 수 있습니다.'])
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
