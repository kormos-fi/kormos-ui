export interface LockPeriod {
  weeks: number
  apy: number
  label: string
}

export const LOCK_PERIODS: LockPeriod[] = [
  { weeks: 1, apy: 15.08, label: '1 week' },
  { weeks: 2, apy: 15.66, label: '2 weeks' },
  { weeks: 4, apy: 16.24, label: '4 weeks' },
]

export const SLIDER_MARKS = [
  { value: 0, label: '1 wk' },
  { value: 1, label: '4 wks' },
  { value: 2, label: '8 wks' },
  { value: 3, label: '13 wks' },
]
