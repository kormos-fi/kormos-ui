import { PublicKey } from '@solana/web3.js';

export interface PoolReserve {
  active: number;
  assetAMint?: PublicKey | { toString(): string } | string;
  asset_a_mint?: PublicKey | { toString(): string } | string;
  assetBMint?: PublicKey | { toString(): string } | string;
  asset_b_mint?: PublicKey | { toString(): string } | string;
  adapters?: Array<{
    adapter?: PublicKey | { toString(): string } | string;
    adapterProgramId?: PublicKey | { toString(): string } | string;
    adapterCommonState?: PublicKey | { toString(): string } | string;
    adapter_common_state?: PublicKey | { toString(): string } | string;
    adapterSpecializedState?: PublicKey | { toString(): string } | string;
    adapter_specialized_state?: PublicKey | { toString(): string } | string;
  }>;
  position?: PublicKey | { toString(): string } | string;
}

export interface PoolAccountData {
  reserves: PoolReserve[];
  baseMint: PublicKey | { toString(): string } | string;
  baseMintDecimals?: number;
  defaultDepositReserve?: number;
  default_deposit_reserve?: number;
  defaultWithdrawReserve?: number;
  default_withdraw_reserve?: number;
  nextWithdrawId?: { toString(): string } | string;
  juniorTiers?: Array<{
    name: number[] | Uint8Array;
    withdrawQueue?: PublicKey | { toString(): string } | string;
    withdrawLockSec?: { toString(): string } | string | number;
  }>;
  pointFarmersQueue?: PublicKey | { toString(): string } | string;
  seniorQueue?: PublicKey | { toString(): string } | string;
}

