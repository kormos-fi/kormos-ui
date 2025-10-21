import { getAccount, getAssociatedTokenAddress } from '@solana/spl-token'
import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { PublicKey } from '@solana/web3.js'
import { useQuery } from '@tanstack/react-query'

interface UseTokenBalanceParams {
  mintAddress: string
  enabled?: boolean
}

export const useTokenBalance = ({ mintAddress, enabled = true }: UseTokenBalanceParams) => {
  const { connection } = useConnection()
  const { publicKey } = useWallet()

  return useQuery({
    queryKey: ['tokenBalance', publicKey?.toString(), mintAddress],
    queryFn: async () => {
      if (!publicKey) {
        return 0
      }

      try {
        const mintPublicKey = new PublicKey(mintAddress)
        const tokenAccountAddress = await getAssociatedTokenAddress(mintPublicKey, publicKey)

        const accountInfo = await getAccount(connection, tokenAccountAddress)

        const balance = Number(accountInfo.amount) / Math.pow(10, 6)
        return balance
      } catch (error) {
        if (error instanceof Error) {
          if (!error.message.includes('could not find account')) {
            console.warn('Token balance fetch warning:', error.message)
          }
        }
        return 0
      }
    },
    enabled: enabled && !!publicKey,
    refetchInterval: 30000,
    staleTime: 10000,
    retry: 1,
    retryDelay: 1000,
  })
}
