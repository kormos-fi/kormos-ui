/**
 * Утилиты для работы с Solana Explorer
 * Генерация ссылок на транзакции, адреса и токены
 */

import { PublicKey } from '@solana/web3.js';
import { getExplorerUrl } from '@/config/rpc';

export type Cluster = 'mainnet-beta' | 'devnet' | 'testnet' | 'localnet';

/**
 * Получить URL для просмотра транзакции в Solana Explorer
 */
export function getExplorerTxUrl(
  signature: string,
  _cluster?: Cluster
): string {
  return getExplorerUrl(signature);
}

/**
 * Получить URL для просмотра адреса в Solana Explorer
 */
export function getExplorerAddressUrl(
  address: PublicKey | string,
  cluster: Cluster = 'mainnet-beta'
): string {
  const baseUrl = cluster === 'mainnet-beta' 
    ? 'https://explorer.solana.com' 
    : `https://explorer.solana.com?cluster=${cluster}`;
  const addr = typeof address === 'string' ? address : address.toString();
  return `${baseUrl}/address/${addr}`;
}

/**
 * Получить URL для просмотра токена в Solana Explorer
 */
export function getExplorerTokenUrl(
  mint: PublicKey | string,
  cluster: Cluster = 'mainnet-beta'
): string {
  const baseUrl = cluster === 'mainnet-beta' 
    ? 'https://explorer.solana.com' 
    : `https://explorer.solana.com?cluster=${cluster}`;
  const mintAddr = typeof mint === 'string' ? mint : mint.toString();
  return `${baseUrl}/token/${mintAddr}`;
}

/**
 * Открыть транзакцию в новой вкладке
 */
export function openExplorerTx(
  signature: string,
  cluster?: Cluster
): void {
  window.open(getExplorerTxUrl(signature, cluster), '_blank');
}

/**
 * Открыть адрес в новой вкладке
 */
export function openExplorerAddress(
  address: PublicKey | string,
  cluster: Cluster = 'mainnet-beta'
): void {
  window.open(getExplorerAddressUrl(address, cluster), '_blank');
}

