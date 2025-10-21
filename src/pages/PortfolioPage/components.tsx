import type { ReactNode } from 'react'

import { Button } from '@/components/Buttons/Button'
import { ConnectWalletButton } from '@/components/Buttons/ConnectWalletButton'

import { WalletIcon } from '@/assets'
import { useCountdown } from '@/hooks'
import { formatTrailingZeros } from '@/utils/formatInputs'

import { formatCurrency } from './helpers'

interface StatItemProps {
  label: string
  value: string
}

const StatItem = ({ label, value }: StatItemProps) => {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-xs text-blue-500 md:text-lg">{label}</span>
      <span className="text-xs text-white md:text-lg">{value}</span>
    </div>
  )
}

interface StatsCardsProps {
  totalDeposited: number
  totalEarned: number
}

export const StatsCards = ({ totalDeposited, totalEarned }: StatsCardsProps) => {
  return (
    <div className="mb-8 flex items-center justify-between gap-6 rounded-3xl bg-blue-950 p-4 md:p-6">
      <StatItem label="Total Deposited" value={`$${formatCurrency(totalDeposited)}`} />
      <div className="flex items-baseline gap-2">
        <span className="text-xs text-blue-500 md:text-lg">Total Earned</span>
        <span className="text-xs text-blue-100 md:text-lg">
          +{formatCurrency(totalEarned)} kUSD
        </span>
      </div>
    </div>
  )
}

interface TableColumn {
  key: string
  label: string
  className?: string
}

interface PortfolioTableProps<T> {
  title: string
  columns: TableColumn[]
  data: T[]
  renderRow: (item: T) => ReactNode
  gridCols: string
}

export const PortfolioTable = <T extends { id: string }>({
  title,
  columns,
  data,
  renderRow,
  gridCols,
}: PortfolioTableProps<T>) => {
  return (
    <div className="mb-8">
      <h2 className="mb-4 text-center text-2xl text-white">{title}</h2>

      <div className="overflow-hidden overflow-x-auto rounded-3xl bg-blue-800">
        <div className="min-w-[540px]">
          {/* Table Header */}
          <div
            className={`grid gap-4 border-b border-blue-800 bg-blue-950 px-4 py-3 text-xs font-normal md:text-sm ${gridCols}`}
          >
            {columns.map((column, index) => (
              <div
                key={column.key}
                className={`text-blue-500 ${index === 0 ? 'text-left' : 'text-right'} ${column.className || ''}`}
              >
                {column.label}
              </div>
            ))}
          </div>

          {/* Table Body */}
          <div className="divide-y divide-blue-800 bg-blue-950">
            {data.map((item) => (
              <div key={item.id}>{renderRow(item)}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

interface ActivePositionRowProps {
  amount: number
  earned: number
  timeLock: string
  apyRate: number
  onWithdraw: () => void
}

export const ActivePositionRow = ({
  amount,
  earned,
  timeLock,
  apyRate,
  onWithdraw,
}: ActivePositionRowProps) => {
  return (
    <div className="grid h-10 grid-cols-5 items-center gap-4 px-4 py-2 text-xs font-normal md:text-sm">
      <div className="text-left text-white">${formatTrailingZeros(formatCurrency(amount))}</div>
      <div className="text-right text-blue-100">
        +{formatTrailingZeros(formatCurrency(earned))} kUSD
      </div>
      <div className="text-right text-white">{timeLock}</div>
      <div className="text-right text-white">{apyRate}%</div>
      <div className="text-right">
        <Button size="sm" variant="secondary" onClick={onWithdraw}>
          Withdraw
        </Button>
      </div>
    </div>
  )
}

interface WithdrawalPositionRowProps {
  amount: number
  earned: number
  timeLeft: number
  apyRate: number
}

export const WithdrawalPositionRow = ({
  amount,
  earned,
  timeLeft,
  apyRate,
}: WithdrawalPositionRowProps) => {
  const countdown = useCountdown(timeLeft)

  return (
    <div className="grid h-10 grid-cols-4 items-center gap-4 px-4 py-2 text-xs font-normal md:text-sm">
      <div className="text-left text-white">${formatTrailingZeros(formatCurrency(amount))}</div>
      <div className="text-right text-blue-100">
        +{formatTrailingZeros(formatCurrency(earned))} kUSD
      </div>
      <div className="text-right text-white">{countdown}</div>
      <div className="text-right text-white">{apyRate}%</div>
    </div>
  )
}

export const ConnectWalletPrompt = () => {
  return (
    <div className="flex items-center justify-center">
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-3xl bg-blue-950 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-900/50">
          <WalletIcon className="h-8 w-8" />
        </div>

        <p className="text-sm text-white md:text-base">
          Connect your wallet to view your positions and track your earnings
        </p>

        <ConnectWalletButton className="w-full" />
      </div>
    </div>
  )
}
