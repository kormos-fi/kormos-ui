import { useCallback, useState } from 'react'

import type {
  Connection as ReownConnection,
  Provider as ReownProvider,
} from '@reown/appkit-utils/solana'
import { useConnection, useWallet } from '@solana/wallet-adapter-react'

import { toast } from '@/components/Toast'

import {
  addComputeUnitLimitInstructions,
  buildMockTransferIx,
  compileVersionedTx,
  confirmWithRebroadcast,
  getComputeUnitLimit,
  signAndSendTx,
} from '@/utils/solana'

export interface UseMockTransactionResult {
  isExecuting: boolean
  txSignature: string | null
  executeMockTransaction: () => Promise<string | undefined>
  reset: () => void
}

export const useMockTransaction = (): UseMockTransactionResult => {
  const [isExecuting, setIsExecuting] = useState(false)
  const [txSignature, setTxSignature] = useState<string | null>(null)

  const { connection } = useConnection()
  const wallet = useWallet()

  const reset = useCallback(() => {
    setTxSignature(null)
    setIsExecuting(false)
  }, [])

  const executeMockTransaction = useCallback(async (): Promise<string | undefined> => {
    if (!wallet.publicKey || !wallet.signTransaction) {
      toast.error('Wallet not connected')
      throw new Error('Wallet not connected')
    }

    setIsExecuting(true)
    const loadingToast = toast.loading('Processing transaction...')

    try {
      // Build mock transfer instruction (self-transfer of 1 lamport)
      const instruction = await buildMockTransferIx({
        authority: wallet.publicKey.toBase58(),
        amount: 1, // 1 lamport = 0.000000001 SOL
      })

      // Add compute unit limit
      const instructions = addComputeUnitLimitInstructions([instruction], getComputeUnitLimit())

      // Get latest blockhash
      const { blockhash: latestBlockhash, lastValidBlockHeight } =
        await connection.getLatestBlockhash()

      // Compile transaction
      const finalTx = compileVersionedTx(wallet.publicKey, latestBlockhash, instructions)

      // Sign and send transaction
      const { signature, serializedBytes } = await signAndSendTx({
        connection: connection as unknown as ReownConnection,
        provider: wallet as unknown as ReownProvider,
        tx: finalTx,
      })

      setTxSignature(signature)

      // Update toast to confirming state
      toast.loading('Confirming transaction...', { id: loadingToast })

      // Confirm transaction with rebroadcast
      await confirmWithRebroadcast(
        connection as unknown as ReownConnection,
        signature,
        lastValidBlockHeight,
        serializedBytes,
      )

      // Success toast
      toast.success('Transaction confirmed successfully', { id: loadingToast })

      return signature
    } catch (error) {
      const err = error as Error
      console.error('Mock transaction failed:', err.message)

      // Error toast
      toast.error(err.message || 'Transaction failed', { id: loadingToast })

      throw error
    } finally {
      setIsExecuting(false)
    }
  }, [connection, wallet])

  return {
    isExecuting,
    txSignature,
    executeMockTransaction,
    reset,
  }
}
