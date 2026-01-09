import { PublicKey } from '@solana/web3.js';
import { BN } from '@coral-xyz/anchor';

export interface PoolData {
  publicKey: PublicKey;
  name: string;
  baseMint: PublicKey;
  curator: PublicKey;
  visible: number;
  mode: number;
  seniorNav: BN;
  seniorLpSupply: BN;
  farmersLpSupply: BN;
  juniorTiers: JuniorTier[];
  pointFarmersQueue: PublicKey;
  seniorQueue: PublicKey;
  juniorQueues: PublicKey[];
  baseMintDecimals: number;
}

export interface JuniorTier {
  name: Uint8Array;
  alpha: BN;
  withdrawLockSec: BN;
  lpSupply: BN;
  nav: BN;
}

export interface JuniorNavInfo {
  label: string;
  nav: string;
  apy?: number | null; // APY percentage, null if not available
}

export interface PoolCardData {
  publicKey: PublicKey;
  name: string;
  baseMint: PublicKey;
  totalNav: string;
  farmersNav: string;
  seniorNav: string;
  seniorApy?: number | null; // APY percentage for Senior tier, null if not available
  juniorNavs: JuniorNavInfo[];
  tiers: TierOption[];
  baseMintDecimals: number;
}

export interface TierOption {
  label: string;
  value: number; // USER_TIER_POINT_FARMER = 255, USER_TIER_SENIOR = 254, or 0-3 for juniors
  withdrawLockDays: number;
}

export interface HoldingData {
  poolName: string;
  poolAddress: PublicKey;
  tier: string;
  amountLP: string;
  amountBase: string;
  withdrawDuration: string;
  lpMint: PublicKey;
  userWallet: PublicKey;
}

export interface WithdrawRequestData {
  publicKey: PublicKey;
  poolName: string;
  poolAddress: PublicKey;
  status: WithdrawRequestStatus;
  amountRequested: string;
  amountFulfilled: string;
  liquidityPaid: string;
  createdAt: Date;
  maturityTs: Date;
  userTier: number;
  targetWallet: PublicKey;
}

export enum WithdrawRequestStatus {
  NEW = 0,
  PENDING = 1,
  COMPLETED = 2,
  CANCELLED = 3,
}

export const WITHDRAW_REQUEST_STATUS_LABELS = {
  [WithdrawRequestStatus.NEW]: 'New',
  [WithdrawRequestStatus.PENDING]: 'Pending',
  [WithdrawRequestStatus.COMPLETED]: 'Completed',
  [WithdrawRequestStatus.CANCELLED]: 'Cancelled',
};

export const USER_TIER_POINT_FARMER = 255;
export const USER_TIER_SENIOR = 254;
export const SECONDS_PER_DAY = 86400;

