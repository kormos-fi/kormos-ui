import { type FC, ReactNode, useState } from 'react'

import { TokenAmountInput } from '@/components/TokenAmountInput'

import { Token } from '@/constants/tokens'
import { formatNumber } from '@/utils/common'
import { formatTrailingZeros } from '@/utils/formatInputs'

import { Button } from '../Buttons/Button'
import { BaseModal } from './BaseModal'

interface WithdrawModalProps {
  availableAmount?: number
  onWithdraw?: (amount: string) => void
  selectedToken: Token
}

export const WithdrawModal: FC<WithdrawModalProps> = ({
  availableAmount = 12486,
  onWithdraw,
  selectedToken,
}) => {
  const [amount, setAmount] = useState('')

  const handleWithdraw = () => {
    if (onWithdraw) {
      onWithdraw(amount)
    }
  }

  return (
    <BaseModal title="Withdraw">
      <div className="space-y-4">
        <StatItem
          label="Initial Amount"
          value={`${formatTrailingZeros(formatNumber(availableAmount))} ${selectedToken.symbol}`}
        />

        <TokenAmountInput
          amount={amount}
          balance={availableAmount}
          selectedToken={selectedToken}
          onAmountChange={setAmount}
        />

        <Button
          onClick={handleWithdraw}
          disabled={!amount || parseFloat(amount) === 0 || parseFloat(amount) > availableAmount}
          className="w-full"
        >
          Withdraw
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
