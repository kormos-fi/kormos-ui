/**
 * RPC Configuration
 * 
 * Centralized configuration for Solana RPC endpoint and network settings.
 * Change the RPC_MODE to switch between local validator and mainnet.
 */

export enum RpcMode {
  LOCAL = 'local',
  MAINNET = 'mainnet',
}

/**
 * RPC Configuration Mode
 * 
 * Set this to:
 * - RpcMode.LOCAL: Use local validator (http://localhost:8899)
 * - RpcMode.MAINNET: Use mainnet Helius RPC
 */
export const RPC_MODE: RpcMode = RpcMode.MAINNET;

/**
 * RPC Endpoints
 */
const RPC_ENDPOINTS = {
  [RpcMode.LOCAL]: 'http://localhost:8899',
  [RpcMode.MAINNET]: 'https://mainnet.helius-rpc.com/?api-key=d0545eeb-b62f-405e-b727-52afb33473f1',
} as const;

/**
 * Network settings for wallet adapter
 */
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';

export const NETWORK_CONFIG = {
  [RpcMode.LOCAL]: WalletAdapterNetwork.Devnet, // Wallet adapter uses Devnet for local
  [RpcMode.MAINNET]: WalletAdapterNetwork.Mainnet,
} as const;

/**
 * Explorer base URLs
 */
const EXPLORER_BASE_URLS = {
  [RpcMode.LOCAL]: 'https://explorer.solana.com',
  [RpcMode.MAINNET]: 'https://explorer.solana.com',
} as const;

/**
 * Get the RPC endpoint based on current mode
 */
export function getRpcEndpoint(): string {
  return RPC_ENDPOINTS[RPC_MODE];
}

/**
 * Get the network for wallet adapter
 */
export function getNetwork(): WalletAdapterNetwork {
  return NETWORK_CONFIG[RPC_MODE];
}

/**
 * Get explorer URL for a transaction signature
 */
export function getExplorerUrl(signature: string): string {
  const baseUrl = EXPLORER_BASE_URLS[RPC_MODE];
  if (RPC_MODE === RpcMode.LOCAL) {
    return `${baseUrl}/tx/${signature}?cluster=custom&customUrl=http://localhost:8899`;
  }
  return `${baseUrl}/tx/${signature}`;
}

/**
 * Check if currently using local validator
 */
export function isLocalMode(): boolean {
  return RPC_MODE === RpcMode.LOCAL;
}

/**
 * Check if currently using mainnet
 */
export function isMainnetMode(): boolean {
  return RPC_MODE === RpcMode.MAINNET;
}

