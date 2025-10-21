import { useCallback, useState } from 'react'

import type { Token } from '@/constants/tokens'
import { USDC_TOKEN } from '@/constants/tokens'
import { useMockTransaction, useUsdcBalance } from '@/hooks'

import { MOCK_APY } from '../constants'

export interface DepositFormData {
  amount: string
  token: Token
}

export interface DepositPool {
  token: string
  apy: number
  totalDeposited: number
}

export const useDeposit = () => {
  const [amount, setAmount] = useState('')
  const [selectedToken, setSelectedToken] = useState<Token>(USDC_TOKEN)
  const { data: usdcBalance = 0 } = useUsdcBalance()

  const { isExecuting, txSignature, executeMockTransaction } = useMockTransaction()

  const handleTokenChange = (token: Token) => {
    setSelectedToken(token)
    setAmount('') // Reset amount when token changes
  }

  const handleDeposit = useCallback(async () => {
    if (!amount || parseFloat(amount) <= 0) {
      return
    }

    await executeMockTransaction()
    setAmount('')
  }, [amount, executeMockTransaction])

  const isValid = amount && parseFloat(amount) > 0 && parseFloat(amount) <= usdcBalance

  return {
    amount,
    selectedToken,
    apy: MOCK_APY,
    isSubmitting: isExecuting,
    isValid,
    txSignature,
    handleAmountChange: setAmount,
    handleTokenChange,
    handleDeposit,
  }
}
