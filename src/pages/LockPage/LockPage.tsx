import { type FC, useState } from 'react'

import { useWallet } from '@solana/wallet-adapter-react'

import { Button } from '@/components/Buttons/Button'
import { ConnectWalletButton } from '@/components/Buttons/ConnectWalletButton'
import { LockModal } from '@/components/Modals'
import { PageWrapper } from '@/components/PageWrapper'
import { TokenAmountInput } from '@/components/TokenAmountInput/TokenAmountInput'

import type { Token } from '@/constants/tokens'
import { USDC_TOKEN } from '@/constants/tokens'
import { useMockTransaction, useUsdcBalance } from '@/hooks'
import { useModal } from '@/stores'

import { PeriodButton, SectionLabels, StatsSection } from './components'
import { LOCK_PERIODS, type LockPeriod } from './constants'

export const LockPage = () => {
  const { open, close } = useModal()
  const { publicKey } = useWallet()
  const { data: usdcBalance = 0 } = useUsdcBalance()
  const { executeMockTransaction } = useMockTransaction()
  const [amount, setAmount] = useState('')
  const [selectedToken, setSelectedToken] = useState<Token>(USDC_TOKEN)
  const [selectedPeriodIndex, setSelectedPeriodIndex] = useState(2) // 4 weeks by default

  const handleTokenChange = (token: Token) => {
    setSelectedToken(token)
    setAmount('')
  }

  const handlePeriodSelect = (index: number) => {
    setSelectedPeriodIndex(index)
  }

  const selectedPeriod = LOCK_PERIODS[selectedPeriodIndex]
  const netAPY = selectedPeriod.apy - 1 // Mock calculation

  const handleConfirmLock = async () => {
    const signature = await executeMockTransaction()
    if (!signature) return

    close()
    setAmount('')
  }

  const handleLock = () => {
    if (!amount || parseFloat(amount) <= 0 || parseFloat(amount) > usdcBalance) return

    const amountNum = parseFloat(amount)
    const netAPY = selectedPeriod.apy - 1
    const projectedEarnings = (amountNum * netAPY) / 100

    open(
      LockModal as unknown as FC<Record<string, unknown>>,
      {
        fromAmount: amountNum,
        fromSymbol: selectedToken.symbol,
        toSymbol: 'kUSD',
        lockAmount: amountNum,
        exitTimer: `${selectedPeriod.weeks} weeks`,
        apyRate: selectedPeriod.apy,
        projectedEarnings,
        receiveAmount: amountNum,
        onConfirm: handleConfirmLock,
      } as object,
    )
  }

  return (
    <PageWrapper
      title="Lock-in for maximum yield"
      subtitle="Deposit USDC and select your redemption period"
    >
      {/* Main Card */}
      <div className="rounded-3xl bg-blue-950 p-4 md:p-6">
        {/* Token Input */}
        <div className="mb-6">
          <TokenAmountInput
            amount={amount}
            balance={usdcBalance}
            selectedToken={selectedToken}
            onAmountChange={setAmount}
            onTokenChange={handleTokenChange}
          />
        </div>

        <SectionLabels exitTimerLabel="Redemption Period" />

        {/* Period Selection Buttons */}
        <div className="mb-6 flex gap-2">
          {LOCK_PERIODS.map((period: LockPeriod, index: number) => (
            <PeriodButton
              key={period.weeks}
              period={period}
              isSelected={selectedPeriodIndex === index}
              onClick={() => handlePeriodSelect(index)}
            />
          ))}
        </div>

        <StatsSection netAPY={netAPY} />

        <div className="pt-4">
          {!publicKey ? (
            <ConnectWalletButton className="w-full" />
          ) : (
            <Button
              onClick={handleLock}
              disabled={!amount || parseFloat(amount) <= 0 || parseFloat(amount) > usdcBalance}
              className="w-full"
            >
              Lock
            </Button>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}
