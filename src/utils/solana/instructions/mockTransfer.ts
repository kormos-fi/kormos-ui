import { PublicKey, SystemProgram, type TransactionInstruction } from '@solana/web3.js'

export interface BuildMockTransferIxParams {
  authority: string
  amount?: number
}

/**
 * Builds a mock SOL transfer instruction that transfers a minimal amount to self.
 * This is useful for testing transaction flows without actual token movements.
 */
export const buildMockTransferIx = async ({
  authority,
  amount = 1, // 1 lamport = 0.000000001 SOL
}: BuildMockTransferIxParams): Promise<TransactionInstruction> => {
  const authorityPubkey = new PublicKey(authority)

  // Create a transfer instruction from authority to authority (self-transfer)
  const instruction = SystemProgram.transfer({
    fromPubkey: authorityPubkey,
    toPubkey: authorityPubkey,
    lamports: amount,
  })

  return instruction
}
