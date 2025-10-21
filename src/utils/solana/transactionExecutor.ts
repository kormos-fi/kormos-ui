import type {
  AnyTransaction as AnySolanaTransaction,
  Connection as ReownConnection,
  Provider as ReownProvider,
} from '@reown/appkit-utils/solana'
import { Transaction, VersionedTransaction } from '@solana/web3.js'

import { delay } from '@/utils/common'

type SignAndSendTxProps = (props: {
  connection: ReownConnection
  provider: ReownProvider
  tx: AnySolanaTransaction
}) => Promise<{ signature: string; serializedBytes?: Uint8Array }>

export const signAndSendTx: SignAndSendTxProps = async ({ connection, provider, tx }) => {
  if (typeof provider.signAndSendTransaction === 'function') {
    const signature = await provider.signAndSendTransaction(tx)
    return { signature }
  }

  if (typeof provider.signTransaction === 'function') {
    const signed = await provider.signTransaction(tx)

    const serializedBytes =
      signed instanceof VersionedTransaction
        ? signed.serialize()
        : new Uint8Array((signed as Transaction).serialize())

    const signature = await connection.sendRawTransaction(serializedBytes, {
      maxRetries: 3,
    })

    return { signature, serializedBytes }
  }

  throw new Error('Unsupported wallet provider')
}

const isTransactionConfirmed = async (
  connection: ReownConnection,
  signature: string,
): Promise<boolean> => {
  const statuses = await connection.getSignatureStatuses([signature])
  const status = statuses?.value?.[0]

  const isConfirmed =
    Boolean(status) &&
    (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized')

  return isConfirmed
}

const hasBlockhashExpired = async (
  connection: ReownConnection,
  lastValidBlockHeight: number,
): Promise<boolean> => {
  const current = await connection.getBlockHeight()
  return current > lastValidBlockHeight
}

export const confirmWithRebroadcast = async (
  connection: ReownConnection,
  signature: string,
  lastValidBlockHeight: number,
  serializedBytes?: Uint8Array,
  options?: { intervalMs?: number },
): Promise<void> => {
  const intervalMs = options?.intervalMs ?? 2000

  for (;;) {
    if (await isTransactionConfirmed(connection, signature)) return
    if (await hasBlockhashExpired(connection, lastValidBlockHeight)) {
      throw new Error('Blockhash expired, transaction not confirmed')
    }

    if (serializedBytes) {
      try {
        await connection.sendRawTransaction(serializedBytes, {
          maxRetries: 0,
        })
      } catch {
        throw new Error('Transaction failed')
      }
    }

    await delay(intervalMs)
  }
}
