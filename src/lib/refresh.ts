/**
 * Pool refresh helper functions
 * 
 * This module provides functions to refresh pools and adapters before operations.
 * It mirrors the Rust refresh_pool_complete logic (which uses update_pool internally).
 */

import { Connection, PublicKey, Transaction } from '@solana/web3.js';
import { Program } from '@coral-xyz/anchor';
import { buildRefreshTransaction } from '../transactions/deposit';
import { AdapterType, DEFAULT_RESERVE_NOT_SET } from './adapters';
import { getDefaultReserveAdapter } from './adapters';

interface PoolAccountData {
  reserves: Array<{
    active: number;
    assetAMint?: { toString(): string } | string;
    asset_a_mint?: { toString(): string } | string;
    assetBMint?: { toString(): string } | string;
    asset_b_mint?: { toString(): string } | string;
    adapters?: Array<Record<string, unknown>>;
    position?: { toString(): string } | string;
  }>;
}

/**
 * Checks if a pool needs refresh before an operation based on default reserve configuration
 * 
 * @param connection - Solana RPC connection
 * @param poolAccount - Pool account data
 * @param defaultReserveIndex - Index of the default reserve (or DEFAULT_RESERVE_NOT_SET)
 * @param operation - Operation name (for error messages)
 * @returns Promise resolving to true if refresh is needed (Kamino adapter), false otherwise
 * @throws Error if default reserve is set but adapter is not Kamino
 */
export async function needsRefreshForDefaultReserve(
  connection: Connection,
  poolAccount: PoolAccountData,
  defaultReserveIndex: number,
  operation: string,
): Promise<boolean> {
  console.log(`[needsRefreshForDefaultReserve] Checking refresh for ${operation}:`, {
    defaultReserveIndex,
    DEFAULT_RESERVE_NOT_SET,
    isNotSet: defaultReserveIndex === DEFAULT_RESERVE_NOT_SET,
  });
  
  // If no default reserve is set, no refresh needed
  if (defaultReserveIndex === DEFAULT_RESERVE_NOT_SET) {
    console.log(`[needsRefreshForDefaultReserve] No default reserve set (${defaultReserveIndex}), no refresh needed`);
    return false;
  }

  console.log(`[needsRefreshForDefaultReserve] Default reserve is set (${defaultReserveIndex}), getting adapter...`);
  
  // Get and validate the adapter
  const defaultAdapter = await getDefaultReserveAdapter(
    connection,
    poolAccount,
    defaultReserveIndex,
    operation,
  );

  if (!defaultAdapter) {
    console.log(`[needsRefreshForDefaultReserve] No adapter found, no refresh needed`);
    return false;
  }

  const { adapterType } = defaultAdapter;
  console.log(`[needsRefreshForDefaultReserve] Adapter type:`, adapterType, `(${AdapterType[adapterType]})`);

  // Only Kamino adapters require refresh
  if (adapterType === AdapterType.Kamino) {
    console.log(`[needsRefreshForDefaultReserve] Kamino adapter detected, refresh REQUIRED`);
    return true;
  }

  // If default reserve is set but adapter is not Kamino, show error
  console.error(`[needsRefreshForDefaultReserve] Unsupported adapter type:`, adapterType);
  throw new Error(
    `Unsupported on-chain configuration: Default reserve at index ${defaultReserveIndex} ` +
    `uses a ${AdapterType[adapterType]} adapter, but only Kamino adapters are supported ` +
    `for default reserve operations. Please contact the pool administrator to update the configuration.`
  );
}

/**
 * Builds a refresh transaction for a pool
 * This is a wrapper around buildRefreshTransaction for reuse
 * 
 * @param connection - Solana RPC connection
 * @param program - Korm program instance
 * @param poolKey - Pool public key
 * @param userAuthority - User authority public key
 * @returns Promise resolving to refresh transaction
 */
export async function buildPoolRefreshTransaction(
  connection: Connection,
  program: Program,
  poolKey: PublicKey,
  userAuthority: PublicKey,
): Promise<Transaction> {
  return buildRefreshTransaction(connection, program, poolKey, userAuthority);
}

