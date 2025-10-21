import { type FC } from 'react'

import { useWallet } from '@solana/wallet-adapter-react'

import { Button } from '@/components/Buttons/Button'
import { ConnectWalletButton } from '@/components/Buttons/ConnectWalletButton'
import { InfoTooltip } from '@/components/InfoTooltip'
import { DepositModal } from '@/components/Modals'
import { PageWrapper } from '@/components/PageWrapper'
import { TokenAmountInput } from '@/components/TokenAmountInput'

import { useUsdcBalance } from '@/hooks'
import { useModal } from '@/stores'

import { useDeposit } from './hooks/useDeposit'

export const EarnPage = () => {
  const { publicKey } = useWallet()
  const { open } = useModal()
  const { data: usdcBalance = 0 } = useUsdcBalance()

  const {
    amount,
    selectedToken,
    apy,
    isSubmitting,
    isValid,
    handleAmountChange,
    handleTokenChange,
    handleDeposit,
  } = useDeposit()

  const handleSubmit = () => {
    if (isValid && !isSubmitting) {
      open(
        DepositModal as unknown as FC<Record<string, unknown>>,
        {
          fromAmount: parseFloat(amount || '0'),
          fromSymbol: selectedToken.symbol,
          toSymbol: 'kUSD',
          stakeAmount: parseFloat(amount || '0'),
          apyRate: apy,
          receiveAmount: parseFloat(amount || '0'),
          onConfirm: () => {
            handleDeposit()
          },
        } as object,
      )
    }
  }

  return (
    <PageWrapper title="Boosted, liquid, protected yield" subtitle="Deposit USDC to start earning">
      <div className="rounded-3xl bg-blue-950 p-4 md:p-6">
        {/* Token Amount Input */}
        <TokenAmountInput
          amount={amount}
          balance={usdcBalance}
          selectedToken={selectedToken}
          onAmountChange={handleAmountChange}
          onTokenChange={handleTokenChange}
        />

        {/* APY Info */}
        <div className="flex items-center justify-between pt-6">
          <div className="flex items-center gap-1">
            <span className="text-xs text-blue-400">Net APY</span>
            <span className="text-xs font-semibold text-white">{apy}%</span>
            <InfoTooltip text="Projected return based on trailing 7-day average yield" />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs text-blue-400">Protected Deposit</span>
            <InfoTooltip text="The liquid deposits act as a senior tranche in the protocol and are protected against losses in the underlying protocols with the junior tranche" />
          </div>
        </div>

        <div className="pt-4">
          {!publicKey ? (
            <ConnectWalletButton className="w-full" />
          ) : (
            <Button onClick={handleSubmit} disabled={!isValid || isSubmitting} className="w-full">
              {isSubmitting ? 'Processing...' : 'Deposit'}
            </Button>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}
