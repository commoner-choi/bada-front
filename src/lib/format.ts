/** 지표가 없으면(null) '-'. 없는 값을 0 으로 보여 주면 수온 0°C, 파고 0m 처럼 실제 예보로 읽힌다. */
export function metric(value: number | null | undefined, unit: string): string {
  return value == null ? '-' : `${value}${unit}`
}

/** 최저~최고. 한쪽만 있으면 그 값, 같으면 하나만 보여 준다. */
export function metricRange(min: number | null | undefined, max: number | null | undefined, unit: string): string {
  if (min == null && max == null) return '-'
  if (min == null || max == null || min === max) return metric(min ?? max, unit)
  return `${min}~${max}${unit}`
}
