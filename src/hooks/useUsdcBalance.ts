import { USDC_MINT_ADDRESS } from '@/constants/tokens'

import { useTokenBalance } from './useTokenBalance'

export const useUsdcBalance = () => {
  return useTokenBalance({
    mintAddress: USDC_MINT_ADDRESS,
  })
}
