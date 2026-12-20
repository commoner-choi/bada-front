/** 서버(FileStorageService)가 받는 형식과 크기. 서버에서 거절당하기 전에 미리 알린다. */
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp'])
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp'

export function checkImageFiles(files: File[], { maxCount }: { maxCount: number }) {
  const accepted: File[] = []
  const problems: string[] = []
  for (const file of files) {
    if (!isAllowedType(file)) {
      problems.push(`${file.name}: jpg, png, gif, webp 사진만 올릴 수 있습니다.`)
    } else if (file.size > MAX_IMAGE_BYTES) {
      problems.push(`${file.name}: ${(file.size / 1024 / 1024).toFixed(1)}MB 입니다. 5MB 이하 사진만 올릴 수 있습니다.`)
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

function isAllowedType(file: File) {
  if (file.type) return ALLOWED_TYPES.has(file.type)
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return ALLOWED_EXTENSIONS.has(extension)
}
