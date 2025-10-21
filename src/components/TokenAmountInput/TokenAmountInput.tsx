import { FC, useState } from 'react'

import { useWallet } from '@solana/wallet-adapter-react'

import { USDCIcon } from '@/assets/USDC'
import { WalletIcon } from '@/assets/WalletIcon'
import type { Token } from '@/constants/tokens'
import { cn } from '@/utils/common'

import { InputButtonsController, TokenSelectButton } from './components'
import { formatAmount } from './helpers'

interface TokenAmountInputProps {
  amount: string
  balance: number
  selectedToken: Token
  tokens?: Token[]
  onAmountChange: (value: string) => void
  onTokenChange?: (token: Token) => void
}

export const TokenAmountInput: FC<TokenAmountInputProps> = ({
  amount,
  balance,
  selectedToken,
  tokens,
  onAmountChange,
}) => {
  const { publicKey } = useWallet()
  const [isOpen, setIsOpen] = useState(false)

  const displayBalance = publicKey ? balance : 0
  const isWalletConnected = !!publicKey

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    onAmountChange(formatAmount(value))
  }

  const handleHalf = () => {
    const halfAmount = displayBalance / 2
    onAmountChange(halfAmount.toString())
  }

  const handleMax = () => {
    onAmountChange(displayBalance.toString())
  }

  const showTokenSelect = tokens && tokens.length > 0

  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 rounded-2xl border border-blue-400 bg-blue-800 p-2">
        <div className="flex items-center justify-end gap-4">
          {isWalletConnected && (
            <div className="flex items-center gap-1">
              <WalletIcon />
              <span className="text-sm text-white">{displayBalance}</span>
            </div>
          )}

          <InputButtonsController
            onHalf={handleHalf}
            onMax={handleMax}
            disabled={!isWalletConnected}
          />
        </div>

        <div className="flex items-center gap-2 pt-2">
          <input
            type="text"
            value={amount}
            onChange={handleAmountChange}
            placeholder="0"
            className={cn(
              'w-full bg-transparent text-2xl font-normal text-white outline-none',
              'placeholder:text-blue-900',
            )}
          />

          {showTokenSelect ? (
            <TokenSelectButton
              selectedToken={selectedToken}
              isOpen={isOpen}
              setIsOpen={setIsOpen}
            />
          ) : (
            <div className="flex min-w-[112px] items-center justify-end gap-2 px-3 py-2">
              {(selectedToken.symbol === 'USDC' || selectedToken.symbol === 'kUSD') &&
              !selectedToken.icon ? (
                <USDCIcon className="size-4" />
              ) : (
                <img src={selectedToken.icon} className="size-4" alt={selectedToken.symbol} />
              )}
              <span className="text-base leading-[16px] text-white">{selectedToken.symbol}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
