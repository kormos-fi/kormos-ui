export interface ActivePosition {
  id: string
  amount: number
  earned: number
  timeLock: string
  apyRate: number
  timeRemaining?: number // Unix timestamp for locked positions
}

export interface WithdrawalPosition {
  id: string
  amount: number
  earned: number
  timeLeft: number
  apyRate: number
}

const now = Math.floor(Date.now() / 1000)

export const MOCK_ACTIVE_POSITIONS: ActivePosition[] = [
  { id: '1', amount: 5000, earned: 125.3, timeLock: 'liquid', apyRate: 8.5 },
  {
    id: '2',
    amount: 2500.75,
    earned: 89.45,
    timeLock: '4 weeks',
    apyRate: 12.8,
    timeRemaining: now + 1 * 86400 + 23 * 3600 + 12 * 60, // 1d 23h 12m
  },
  { id: '3', amount: 750.2, earned: 15.67, timeLock: 'liquid', apyRate: 8.5 },
  {
    id: '4',
    amount: 10000,
    earned: 420.8,
    timeLock: '12 weeks',
    apyRate: 15.2,
    timeRemaining: now + 42 * 86400 + 5 * 3600, // ~6 weeks remaining
  },
  {
    id: '5',
    amount: 1500.5,
    earned: 48.22,
    timeLock: '8 weeks',
    apyRate: 13.5,
    timeRemaining: now + 28 * 86400 + 10 * 3600 + 30 * 60, // ~4 weeks remaining
  },
  { id: '6', amount: 3200, earned: 72.15, timeLock: 'liquid', apyRate: 8.5 },
  {
    id: '7',
    amount: 8000,
    earned: 296.4,
    timeLock: '6 weeks',
    apyRate: 14.1,
    timeRemaining: now + 21 * 86400 + 14 * 3600 + 45 * 60, // ~3 weeks remaining
  },
]

export const MOCK_WITHDRAWAL_POSITIONS: WithdrawalPosition[] = [
  { id: '1', amount: 4500, earned: 112.8, timeLeft: now + 23 * 3600 + 15 * 60, apyRate: 8.5 }, // 23h 15m
  { id: '2', amount: 1800.25, earned: 64.32, timeLeft: now + 5 * 60, apyRate: 12.8 }, // 5m
  { id: '3', amount: 6200, earned: 178.45, timeLeft: now + 27 * 3600 + 22 * 60, apyRate: 10.3 }, // 27h 22m
  { id: '4', amount: 950.5, earned: 28.67, timeLeft: now + 45 * 60, apyRate: 9.1 }, // 45m
  { id: '5', amount: 3300, earned: 94.55, timeLeft: now + 2 * 3600, apyRate: 11.2 }, // 2h
  {
    id: '6',
    amount: 7800.75,
    earned: 289.34,
    timeLeft: now + 1 * 86400 + 15 * 3600 + 22 * 60,
    apyRate: 14.1,
  }, // 1d 15h 22m
  { id: '7', amount: 2100, earned: 79.25, timeLeft: now + 2 * 86400 + 10 * 60, apyRate: 13.5 }, // 2d 10m
]

// Active: 30,951.45 + Withdrawal: 26,651.5 = 57,602.95
export const TOTAL_DEPOSITED = 57602.95

// Active: 1,067.99 + Withdrawal: 847.38 = 1,915.37
export const TOTAL_EARNED = 1915.37
