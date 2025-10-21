import { type FC, ReactNode } from 'react'

import { ArrowDown } from 'lucide-react'

import { formatNumber } from '@/utils/common'

import { Button } from '../Buttons/Button'
import { BaseModal } from './BaseModal'

interface DepositModalProps {
  fromAmount: number
  fromSymbol: string
  toSymbol: string
  stakeAmount: number
  apyRate: number
  receiveAmount: number
  onConfirm?: () => void
}

export const DepositModal: FC<DepositModalProps> = ({
  fromAmount,
  fromSymbol,
  toSymbol,
  stakeAmount,
  apyRate,
  receiveAmount,
  onConfirm,
}) => {
  return (
    <BaseModal title="Confirm Deposit">
      <div className="space-y-4">
        {/* Mint */}
        <div>
          <div className="flex items-center justify-between pb-3">
            <span className="text-lg font-semibold text-blue-500">Mint</span>
            <div className="text-right font-semibold text-white">
              <div className="font-normal">
                {formatNumber(fromAmount)} <span>{fromSymbol}</span>
              </div>
              <div className="flex items-center justify-end gap-2 text-white">
                <ArrowDown size={16} />
              </div>
              <div className="font-normal">
                {formatNumber(fromAmount)} <span>{toSymbol}</span>
              </div>
            </div>
          </div>
          <div className="h-px bg-blue-800" />
        </div>

        {/* Stake */}
        <div className="space-y-3">
          <StatItem label="Stake" value={`${formatNumber(stakeAmount)} ${toSymbol}`} />
          <StatItem label="APY Rate" value={`${apyRate}%`} />
          <div className="h-px bg-blue-800" />
        </div>

        <StatItem label="Receive" value={`${formatNumber(receiveAmount)} ${toSymbol}`} />

        <Button onClick={onConfirm} className="w-full">
          Confirm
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
