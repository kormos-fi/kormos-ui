import {
  ComputeBudgetProgram,
  PublicKey,
  type TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'

export const getComputeUnitLimit = (): number => 400_000

export const addComputeUnitLimitInstructions = (
  base: TransactionInstruction[],
  computeUnits: number,
): TransactionInstruction[] => [
  ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
  ...base,
]

export const compileVersionedTx = (
  payerKey: PublicKey,
  blockhash: string,
  instructions: TransactionInstruction[],
): VersionedTransaction => {
  const message = new TransactionMessage({
    payerKey,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message()

  return new VersionedTransaction(message)
}
