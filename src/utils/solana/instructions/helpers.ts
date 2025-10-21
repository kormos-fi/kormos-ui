import { TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddress } from '@solana/spl-token'
import { PublicKey } from '@solana/web3.js'

export const ata2022 = (owner: PublicKey, mint: PublicKey) =>
  getAssociatedTokenAddress(mint, owner, true, TOKEN_2022_PROGRAM_ID)
