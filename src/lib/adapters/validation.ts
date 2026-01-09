/**
 * Adapter validation utilities
 * 
 * This module provides functions to validate adapter instances and reserves.
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { AdapterType, AdapterInstance, ReserveInfo } from './types';
import { getAdapterType, validateAdapter } from './index';

/**
 * Constant indicating that no default reserve is set
 */
export const DEFAULT_RESERVE_NOT_SET = 255;

/**
 * Validates that a reserve has a supported adapter at the main adapter index (0)
 * 
 * @param connection - Solana RPC connection
 * @param reserve - Reserve information
 * @param reserveIndex - Index of the reserve (for error messages)
 * @param operation - Operation name (for error messages, e.g., "deposit", "withdraw")
 * @returns Promise resolving to the adapter instance if valid
 * @throws Error if reserve is not active, has no adapter at index 0, or adapter is not Dummy/Kamino
 */
export async function validateReserveAdapter(
  connection: Connection,
  reserve: ReserveInfo,
  reserveIndex: number,
  operation: string,
): Promise<AdapterInstance> {
  // Check reserve is active
  if (reserve.active !== 1) {
    throw new Error(
      `Cannot perform ${operation}: Reserve at index ${reserveIndex} is not active. ` +
      `Only active reserves can be used for ${operation} operations.`
    );
  }

  // Check adapter exists at index 0 (main adapter)
  if (!reserve.adapters || reserve.adapters.length === 0) {
    throw new Error(
      `Cannot perform ${operation}: Reserve at index ${reserveIndex} has no adapters configured. ` +
      `At least one adapter must be configured at index 0.`
    );
  }

  const adapterInstance = reserve.adapters[0];
  const defaultPubkey = PublicKey.default.toString();

  // Check adapter is initialized
  if (adapterInstance.adapter === defaultPubkey) {
    throw new Error(
      `Cannot perform ${operation}: Reserve at index ${reserveIndex} has no adapter configured at index 0. ` +
      `The main adapter (index 0) must be initialized before performing ${operation} operations.`
    );
  }

  // Validate adapter type is supported (Dummy or Kamino)
  try {
    const adapterCommonStatePubkey = new PublicKey(adapterInstance.adapterCommonState);
    const adapterType = await getAdapterType(connection, adapterCommonStatePubkey);
    validateAdapter(adapterType);

    return adapterInstance;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('Unknown adapter type') || errorMessage.includes('Unsupported adapter type')) {
      throw new Error(
        `Cannot perform ${operation}: Reserve at index ${reserveIndex} uses an unsupported adapter type. ` +
        `Only Dummy (${AdapterType.Dummy}) and Kamino (${AdapterType.Kamino}) adapters are supported. ` +
        `The adapter at index 0 must be either a Dummy or Kamino adapter. ` +
        `Original error: ${errorMessage}`
      );
    }
    throw error;
  }
}

/**
 * Gets and validates the adapter for a default reserve operation
 * 
 * @param connection - Solana RPC connection
 * @param poolAccount - Pool account data
 * @param defaultReserveIndex - Index of the default reserve (or DEFAULT_RESERVE_NOT_SET)
 * @param operation - Operation name (for error messages)
 * @returns Promise resolving to adapter instance and type if valid, or null if no default reserve
 * @throws Error if default reserve is invalid or adapter is not supported
 */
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

export async function getDefaultReserveAdapter(
  connection: Connection,
  poolAccount: PoolAccountData,
  defaultReserveIndex: number,
  operation: string,
): Promise<{ adapterInstance: AdapterInstance; adapterType: AdapterType } | null> {
  // If no default reserve is set, return null
  if (defaultReserveIndex === DEFAULT_RESERVE_NOT_SET) {
    return null;
  }

  // Validate reserve index
  if (defaultReserveIndex >= poolAccount.reserves.length) {
    throw new Error(
      `Cannot perform ${operation}: Invalid default reserve index ${defaultReserveIndex}. ` +
      `Pool has ${poolAccount.reserves.length} reserve(s), but index ${defaultReserveIndex} was requested.`
    );
  }

  const reserve = poolAccount.reserves[defaultReserveIndex];
  
  // Debug: Log the reserve structure to see what fields are available
  console.log(`[getDefaultReserveAdapter] Reserve at index ${defaultReserveIndex}:`, {
    active: reserve.active,
    assetAMint: reserve.assetAMint?.toString(),
    assetBMint: reserve.assetBMint?.toString(),
    asset_a_mint: reserve.asset_a_mint?.toString(),
    asset_b_mint: reserve.asset_b_mint?.toString(),
    adapters: reserve.adapters,
    adaptersLength: reserve.adapters?.length,
    reserveKeys: Object.keys(reserve),
  });
  
  // Try both camelCase and snake_case field names (Anchor might use either)
  const assetAMint = reserve.assetAMint || reserve.asset_a_mint;
  const assetBMint = reserve.assetBMint || reserve.asset_b_mint;
  
  // Normalize reserve structure for validation
  const normalizedReserve: ReserveInfo = {
    active: reserve.active,
    assetAMint: assetAMint?.toString() || PublicKey.default.toString(),
    assetBMint: assetBMint?.toString() || PublicKey.default.toString(),
    adapters: reserve.adapters?.map((adapter: Record<string, unknown>) => {
      // Try both camelCase and snake_case
      const adapterProgramId = adapter.adapter || adapter.adapterProgramId;
      const adapterCommonState = adapter.adapterCommonState || adapter.adapter_common_state;
      const adapterSpecializedState = adapter.adapterSpecializedState || adapter.adapter_specialized_state;
      
      console.log(`[getDefaultReserveAdapter] Adapter instance:`, {
        adapter: adapterProgramId?.toString(),
        adapterCommonState: adapterCommonState?.toString(),
        adapterSpecializedState: adapterSpecializedState?.toString(),
        adapterKeys: Object.keys(adapter),
      });
      
      return {
        adapter: adapterProgramId?.toString() || PublicKey.default.toString(),
        adapterCommonState: adapterCommonState?.toString() || PublicKey.default.toString(),
        adapterSpecializedState: adapterSpecializedState?.toString() || PublicKey.default.toString(),
      };
    }) || [],
    position: reserve.position?.toString() || reserve.position,
  };

  // Validate reserve and get adapter
  const adapterInstance = await validateReserveAdapter(
    connection,
    normalizedReserve,
    defaultReserveIndex,
    operation,
  );

  // Get adapter type
  const adapterCommonStatePubkey = new PublicKey(adapterInstance.adapterCommonState);
  console.log(`[getDefaultReserveAdapter] Fetching adapter type from:`, adapterCommonStatePubkey.toString());
  const adapterType = await getAdapterType(connection, adapterCommonStatePubkey);
  console.log(`[getDefaultReserveAdapter] Detected adapter type:`, adapterType, `(${AdapterType[adapterType]})`);

  return { adapterInstance, adapterType };
}

