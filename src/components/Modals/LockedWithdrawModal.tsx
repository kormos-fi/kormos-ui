import { type FC, ReactNode, useState } from 'react'

import { TokenAmountInput } from '@/components/TokenAmountInput'

import { Token } from '@/constants/tokens'
import { useCountdown } from '@/hooks'
import { formatNumber } from '@/utils/common'
import { formatTrailingZeros } from '@/utils/formatInputs'

import { Button } from '../Buttons/Button'
import { BaseModal } from './BaseModal'

interface LockedWithdrawModalProps {
  lockAmount: number
  duration: string
  timeRemaining: number // Unix timestamp
  selectedToken: Token
  onStartWithdraw?: (amount: string) => void
}

export const LockedWithdrawModal: FC<LockedWithdrawModalProps> = ({
  lockAmount,
  duration,
  timeRemaining,
  selectedToken,
  onStartWithdraw,
}) => {
  const [amount, setAmount] = useState('')
  const countdown = useCountdown(timeRemaining)

  const handleStartWithdraw = () => {
    if (onStartWithdraw) {
      onStartWithdraw(amount)
    }
  }

  return (
    <BaseModal title="Withdraw">
      <div className="space-y-3">
        <StatItem
          label="Lock Amount"
          value={`${formatTrailingZeros(formatNumber(lockAmount))} ${selectedToken.symbol}`}
        />
        <StatItem label="Duration" value={duration} />
        <StatItem label="Time Remaining" value={countdown} />

        <TokenAmountInput
          amount={amount}
          balance={lockAmount}
          selectedToken={selectedToken}
          onAmountChange={setAmount}
        />

        <Button
          onClick={handleStartWithdraw}
          disabled={!amount || parseFloat(amount) === 0 || parseFloat(amount) > lockAmount}
          className="w-full"
        >
          Start withdraw
        </Button>
      </div>
    </BaseModal>
  )
}

const StatItem = ({ label, value }: { label: string; value: ReactNode }) => {
  return (
    <div className="flex items-center justify-between">
      <span className="text-lg font-semibold text-blue-500">{label}</span>
      <span className="font-normal text-white">{value}</span>
    </div>
  )
}
