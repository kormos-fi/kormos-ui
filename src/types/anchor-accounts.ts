import { PublicKey } from '@solana/web3.js';
import { BN } from '@coral-xyz/anchor';
import type { Program } from '@coral-xyz/anchor';
import type { PoolAccountData } from './pool';

/**
 * Withdraw Request account structure
 */
export interface WithdrawRequestAccount {
  id: BN;
  userTier: number;
  status: unknown;
  owner: PublicKey;
  lpEscrow: PublicKey;
  targetWallet: PublicKey;
  amountRequested: BN;
  amountFulfilled: BN;
}

/**
 * Pool account with public key
 */
export interface PoolAccountWithKey {
  publicKey: PublicKey;
  account: PoolAccountData;
}

/**
 * Type-safe wrapper for Anchor program accounts
 */
export interface KormProgramAccounts {
  pool: {
    fetch: (key: PublicKey) => Promise<PoolAccountData>;
    all: () => Promise<PoolAccountWithKey[]>;
  };
  withdrawRequest: {
    fetch: (key: PublicKey) => Promise<WithdrawRequestAccount>;
  };
}

/**
 * Helper type for type-safe program account access
 */
export type KormProgram = Program & {
  account: KormProgramAccounts;
};

/**
 * Type guard to check if program has typed accounts
 */
export function hasTypedAccounts(program: Program): program is KormProgram {
  return 'account' in program && typeof program.account === 'object';
}

/**
 * Helper function to safely access program accounts with type safety
 */
export function getProgramAccounts(program: Program): KormProgramAccounts {
  return program.account as KormProgramAccounts;
}

