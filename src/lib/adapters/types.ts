/**
 * Adapter types and enums
 * 
 * This module defines the types used for adapter account collection.
 * It mirrors the Rust AdapterType and StepKind enums.
 */

/**
 * Adapter type enumeration
 */
export enum AdapterType {
  Dummy = 0,
  Kamino = 1,
}

/**
 * Step kind enumeration (operation types)
 * Mirrors korm::state::pipeline::StepKind
 */
export enum StepKind {
  NOP = 0,
  DEPOSIT = 1,
  WITHDRAW = 2,
  LOCK = 3,
  UNLOCK = 4,
  BORROW = 5,
  REPAY = 6,
  LOCK_TO_POSITION = 7,
  UNLOCK_FROM_POSITION = 8,
  TRANSFER_POOL_TO_RESERVE = 9,
  TRANSFER_RESERVE_TO_POOL = 10,
}

/**
 * Account metadata for Solana instructions
 */
export interface AccountMeta {
  pubkey: string;
  isSigner: boolean;
  isWritable: boolean;
}

/**
 * Parameters for getting remaining accounts
 */
export interface RemainingAccountsParams {
  adapterType: AdapterType;
  stepKind: StepKind;
  adapterCommonState: string;
  adapterSpecializedState: string;
  reserveAssetBVault?: string;
  kormAuthority?: string;
  position?: string;
  adapterProgramId: string;
}

/**
 * Adapter instance from a reserve
 */
export interface AdapterInstance {
  adapter: string; // adapter program ID
  adapterCommonState: string;
  adapterSpecializedState: string;
}

/**
 * Reserve information
 */
export interface ReserveInfo {
  active: number;
  assetAMint: string;
  assetBMint: string;
  adapters: AdapterInstance[];
  position?: string;
}

