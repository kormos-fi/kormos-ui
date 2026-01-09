/**
 * Adapter remaining accounts library
 * 
 * This module provides a centralized way to get remaining accounts for adapter operations.
 * It mirrors the Rust utils/src/remaining_accounts/mod.rs implementation.
 * 
 * Usage:
 * ```typescript
 * import { remainingAccounts, getAdapterType, validateAdapter } from './lib/adapters';
 * 
 * // Get adapter type from adapter_common_state
 * const adapterType = await getAdapterType(connection, adapterCommonState);
 * 
 * // Validate adapter is supported
 * validateAdapter(adapterType);
 * 
 * // Get remaining accounts
 * const accounts = await remainingAccounts({
 *   connection,
 *   adapterType,
 *   stepKind: StepKind.DEPOSIT,
 *   adapterCommonState: adapterCommonState.toString(),
 *   adapterSpecializedState: adapterSpecializedState.toString(),
 *   adapterProgramId: adapterProgramId.toString(),
 * });
 * ```
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { AdapterType, StepKind, AccountMeta, RemainingAccountsParams } from './types';
import { dummyRemainingAccounts } from './dummy';
import { kaminoRemainingAccounts } from './kamino';

/**
 * Gets the adapter type from adapter_common_state account
 * 
 * @param connection - Solana RPC connection
 * @param adapterCommonState - Pubkey of the adapter common state account
 * @returns Promise resolving to AdapterType
 * @throws Error if account cannot be fetched or adapter type is unknown
 */
export async function getAdapterType(
  connection: Connection,
  adapterCommonState: PublicKey,
): Promise<AdapterType> {
  console.log(`[getAdapterType] Fetching adapter type from account:`, adapterCommonState.toString());
  const account = await connection.getAccountInfo(adapterCommonState);
  if (!account) {
    throw new Error(`Failed to fetch adapter_common_state account: ${adapterCommonState.toString()}`);
  }

  console.log(`[getAdapterType] Account data length:`, account.data.length);
  console.log(`[getAdapterType] Account owner:`, account.owner.toString());

  // Parse adapter type
  // Structure: discriminator (8 bytes) + version (1) + base_mint_decimals (1) + asset_a_mint_decimals (1) + asset_b_mint_decimals (1) + adapter_type (1)
  // So adapter_type is at offset 12
  if (account.data.length < 13) {
    throw new Error(`Adapter common state account data too small: ${account.data.length} bytes (expected at least 13)`);
  }

  const adapterType = account.data[12];
  console.log(`[getAdapterType] Raw adapter type byte (at offset 12):`, adapterType);
  console.log(`[getAdapterType] First 16 bytes of account data:`, Array.from(account.data.slice(0, 16)).map(b => `0x${b.toString(16).padStart(2, '0')}`).join(' '));
  console.log(`[getAdapterType] Structure: discriminator[0-7], version[8]=${account.data[8]}, base_mint_decimals[9]=${account.data[9]}, asset_a_mint_decimals[10]=${account.data[10]}, asset_b_mint_decimals[11]=${account.data[11]}, adapter_type[12]=${account.data[12]}`);
  
   
  switch (adapterType) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
    case AdapterType.Dummy:
      console.log(`[getAdapterType] Detected: Dummy (${adapterType})`);
      return AdapterType.Dummy;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
    case AdapterType.Kamino:
      console.log(`[getAdapterType] Detected: Kamino (${adapterType})`);
      return AdapterType.Kamino;
    default:
      throw new Error(`Unknown adapter type: ${adapterType} (expected 0 for Dummy or 1 for Kamino)`);
  }
}

/**
 * Validates that an adapter type is supported (Dummy or Kamino)
 * 
 * @param adapterType - The adapter type to validate
 * @throws Error if adapter type is not supported
 */
export function validateAdapter(adapterType: AdapterType): void {
  if (adapterType !== AdapterType.Dummy && adapterType !== AdapterType.Kamino) {
    throw new Error(
      `Unsupported adapter type: ${adapterType}. ` +
      `Only Dummy (${AdapterType.Dummy}) and Kamino (${AdapterType.Kamino}) adapters are supported.`
    );
  }
}

/**
 * Returns ordered array of AccountMeta to be added to remaining_accounts for adapter operations.
 * 
 * This function mirrors the Rust `remaining_accounts()` function.
 * 
 * @param params - Parameters for getting remaining accounts
 * @returns Promise resolving to array of AccountMeta with correct mutability flags
 * @throws Error if adapter type is unknown or operation fails
 */
export async function remainingAccounts(
  params: RemainingAccountsParams & { connection: Connection },
): Promise<AccountMeta[]> {
  const {
    connection,
    adapterType,
    stepKind,
    adapterCommonState,
    adapterSpecializedState,
    reserveAssetBVault: _reserveAssetBVault,
    kormAuthority,
    position,
    adapterProgramId,
  } = params;

  const adapterCommonStatePubkey = new PublicKey(adapterCommonState);
  const adapterSpecializedStatePubkey = new PublicKey(adapterSpecializedState);
  const adapterProgramIdPubkey = new PublicKey(adapterProgramId);

  let accounts: AccountMeta[];

  switch (adapterType) {
    case AdapterType.Dummy: {
      accounts = await dummyRemainingAccounts(
        connection,
        stepKind,
        adapterCommonStatePubkey,
        adapterSpecializedStatePubkey,
        adapterProgramIdPubkey,
      );
      break;
    }

    case AdapterType.Kamino: {
      const kormAuthorityPubkey = kormAuthority ? new PublicKey(kormAuthority) : undefined;
      const positionPubkey = position ? new PublicKey(position) : undefined;
      
      accounts = await kaminoRemainingAccounts(
        connection,
        stepKind,
        adapterCommonStatePubkey,
        adapterSpecializedStatePubkey,
        kormAuthorityPubkey,
        positionPubkey,
      );
      break;
    }

    default: {
      throw new Error(`Unknown adapter type: ${adapterType}`);
    }
  }

  // Add adapter program ID as the last remaining account (readonly)
  accounts.push({
    pubkey: adapterProgramId,
    isSigner: false,
    isWritable: false,
  });

  return accounts;
}

/**
 * Gets adapter accounts for a Korm instruction (deposit, withdraw, claim_liquidity, etc.)
 * 
 * This function builds the complete adapter accounts array including:
 * - adapter_common_state (mut)
 * - adapter_specialized_state (mut)
 * - source_wallet (mut) - varies by operation
 * - destination_wallet (mut) - varies by operation
 * - source_authority (signer) - korm_authority_pda
 * - remaining accounts from adapter-specific helper
 * - adapter_program_id (readonly) - last account
 * 
 * @param params - Parameters for building adapter accounts
 * @returns Promise resolving to array of PublicKey accounts
 */
export interface GetAdapterAccountsParams {
  connection: Connection;
  adapterType: AdapterType;
  stepKind: StepKind;
  adapterCommonState: PublicKey;
  adapterSpecializedState: PublicKey;
  adapterProgramId: PublicKey;
  sourceWallet: PublicKey;
  destinationWallet: PublicKey;
  kormAuthority: PublicKey;
  reserveAssetBVault?: PublicKey;
  position?: PublicKey;
}

export async function getAdapterAccounts(
  params: GetAdapterAccountsParams,
): Promise<PublicKey[]> {
  const {
    connection,
    adapterType,
    stepKind,
    adapterCommonState,
    adapterSpecializedState,
    adapterProgramId,
    sourceWallet,
    destinationWallet,
    kormAuthority,
    reserveAssetBVault,
    position,
  } = params;

  // Get remaining accounts from adapter-specific helper
  // This already includes adapter_program_id as the last account
  const remaining = await remainingAccounts({
    connection,
    adapterType,
    stepKind,
    adapterCommonState: adapterCommonState.toString(),
    adapterSpecializedState: adapterSpecializedState.toString(),
    reserveAssetBVault: reserveAssetBVault?.toString(),
    kormAuthority: kormAuthority.toString(),
    position: position?.toString(),
    adapterProgramId: adapterProgramId.toString(),
  });

  // Build complete adapter accounts array:
  // 0=adapter_common_state (mut), 1=specialized_state (mut), 2=source_wallet (mut), 3=destination_wallet (mut), 4=source_authority (signer), 5+=remaining
  const accounts: PublicKey[] = [
    adapterCommonState,      // index 0: adapter_common_state (mut)
    adapterSpecializedState,  // index 1: adapter_specialized_state (mut)
    sourceWallet,             // index 2: source_wallet (mut)
    destinationWallet,        // index 3: destination_wallet (mut)
    kormAuthority,            // index 4: source_authority (signer)
  ];

  // Add remaining accounts (includes adapter_program_id as the last account)
  for (const accountMeta of remaining) {
    accounts.push(new PublicKey(accountMeta.pubkey));
  }

  return accounts;
}

// Re-export types and enums for convenience
// Enums can be exported as values
export { AdapterType, StepKind } from './types';
// Interfaces are type-only, so they must be exported as types
export type { AccountMeta, RemainingAccountsParams } from './types';

// Re-export validation functions
export { getDefaultReserveAdapter, validateReserveAdapter, DEFAULT_RESERVE_NOT_SET } from './validation';

