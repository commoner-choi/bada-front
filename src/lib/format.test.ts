import { describe, expect, it } from 'vitest'
import { metric, metricRange } from './format'
import { normalizeSpot } from './api'

describe('값이 없는 지표', () => {
  it('없는 값은 0 이 아니라 - 로 보인다. 수온 0°C 는 실제로 있을 수 있는 값이다', () => {
    expect(metric(null, '°C')).toBe('-')
    expect(metric(0, '°C')).toBe('0°C')
    expect(metric(1.25, 'm')).toBe('1.25m')
  })

  it('범위는 있는 쪽만 보여 주고 같으면 하나로 줄인다', () => {
    expect(metricRange(null, null, 'm')).toBe('-')
    expect(metricRange(0.5, null, 'm')).toBe('0.5m')
    expect(metricRange(1, 1, 'm')).toBe('1m')
    expect(metricRange(0.5, 1.5, 'm')).toBe('0.5~1.5m')
  })
})

describe('장소 응답 바꾸기', () => {
  it('응답에 없는 지표는 0 으로 채우지 않는다', () => {
    const spot = normalizeSpot({ spotId: 1, experience: 'surfing', name: '인구해변', lat: 37.9, lng: 128.7, waveHeight: 1.2 })

    expect(spot.experience).toBe('surfing')
    if (spot.experience !== 'surfing') return
    expect(spot.avgWvhgt).toBe(1.2)
    expect(spot.avgWvpd).toBeNull()
    expect(spot.avgWtem).toBeNull()
  })

  it('고른 시간대의 예보에 없는 지표를 다른 시간대 값으로 채우지 않는다', () => {
    const raw = {
      spotId: 1, experience: 'surfing', spotName: '양양', lat: 38, lng: 128.7, forecastDate: '2026-12-20',
      forecasts: [
        { timeSlot: '오전', totalIndex: '좋음', metrics: { waveHeight: 1.2, waterTemperature: 14.5 } },
        { timeSlot: '오후', totalIndex: '나쁨', metrics: { waveHeight: 2.5 } },
      ],
    }

    const spot = normalizeSpot(raw, undefined, '오후')

    expect(spot.totalIndex).toBe('나쁨')
    if (spot.experience !== 'surfing') throw new Error('surfing expected')
    expect(spot.avgWvhgt).toBe(2.5)
    expect(spot.avgWtem).toBeNull()
  })
})
