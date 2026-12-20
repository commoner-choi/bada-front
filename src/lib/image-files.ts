/** 서버(FileStorageService)가 받는 형식과 크기. 서버에서 거절당하기 전에 미리 알린다. */
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp'])
const MB = 1024 * 1024
/** 서버가 받는 한 장의 크기. 이보다 큰 사진은 올리기 전에 줄인다. */
export const MAX_IMAGE_BYTES = 5 * MB
/** 이보다 큰 파일은 휴대폰에서 열다 멈출 수 있어 줄이지 않고 뺀다. */
const MAX_SOURCE_BYTES = 40 * MB
/** 서버가 저장하는 긴 변과 같다. 더 크게 올려도 서버가 줄이므로 미리 줄여 올리는 시간을 아낀다. */
export const MAX_IMAGE_EDGE = 2048
const JPEG_QUALITY = 0.85
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp'

export function checkImageFiles(files: File[], { maxCount }: { maxCount: number }) {
  const accepted: File[] = []
  const problems: string[] = []
  for (const file of files) {
    const size = `${(file.size / MB).toFixed(1)}MB 입니다.`
    if (!isAllowedType(file)) {
      problems.push(`${file.name}: jpg, png, gif, webp 사진만 올릴 수 있습니다.`)
    } else if (isGif(file) && file.size > MAX_IMAGE_BYTES) {
      problems.push(`${file.name}: ${size} GIF 는 5MB 이하만 올릴 수 있습니다.`)
    } else if (file.size > MAX_SOURCE_BYTES) {
      problems.push(`${file.name}: ${size} 40MB 이하 사진만 올릴 수 있습니다.`)
    } else {
      accepted.push(file)
    }
  }
  if (accepted.length > maxCount) {
    accepted.length = maxCount
    problems.push(`사진은 ${maxCount}장까지 올릴 수 있어 앞의 ${maxCount}장만 골랐습니다.`)
  }
  return { accepted, problems }
}

/** 비율을 지켜 긴 변이 maxEdge 이하가 되는 크기. 작은 사진은 키우지 않는다. */
export function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * 큰 사진을 올리기 전에 이 기기에서 줄인다(긴 변 2048, JPEG).
 * 휴대폰 사진은 5MB 를 넘는 일이 많아 전에는 아예 올릴 수 없었고, 원본을 그대로 보내 데이터와 시간을 썼다.
 * 방향 정보대로 세워 그리므로 세로 사진이 눕지 않는다. 브라우저가 열지 못하면 원본을 보내 서버가 판단한다.
 * GIF 는 줄이면 움직임이 사라지므로 그대로 둔다.
 */
export async function shrinkForUpload(file: File): Promise<File> {
  if (isGif(file) || typeof createImageBitmap !== 'function') return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_IMAGE_EDGE)
    if (width === bitmap.width && height === bitmap.height && file.size <= MAX_IMAGE_BYTES) return file
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    // JPEG 에는 투명이 없어 투명한 곳이 검게 나온다. 흰색으로 먼저 칠한다.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) return file
    const name = file.name.replace(/\.[^.]*$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified })
  } finally {
    bitmap.close()
  }
}

/** 휴대폰 메모리를 아끼려고 한 장씩 줄인다. */
export async function shrinkAllForUpload(files: File[]): Promise<File[]> {
  const result: File[] = []
  for (const file of files) result.push(await shrinkForUpload(file))
  return result
}

function isGif(file: File) {
  return file.type ? file.type === 'image/gif' : file.name.toLowerCase().endsWith('.gif')
}

function isAllowedType(file: File) {
  if (file.type) return ALLOWED_TYPES.has(file.type)
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return ALLOWED_EXTENSIONS.has(extension)
}
