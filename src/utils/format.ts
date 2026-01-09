import { BN } from '@coral-xyz/anchor';
import { SECONDS_PER_DAY } from '../types';

// Function intentionally accepts both BN and number for convenience
// eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
export function formatLamports(lamports: BN | number, decimals: number): string {
  if (typeof lamports === 'number') {
    const divisor = Math.pow(10, decimals);
    return (lamports / divisor).toFixed(decimals > 6 ? 6 : 2);
  }
  
  // Handle BN: use string division to avoid overflow
  const divisorBN = new BN(10).pow(new BN(decimals));
  const wholePart = lamports.div(divisorBN);
  const remainder = lamports.mod(divisorBN);
  
  // Format the decimal part
  const decimalPlaces = decimals > 6 ? 6 : 2;
  const remainderStr = remainder.toString().padStart(decimals, '0');
  const decimalPart = remainderStr.slice(0, decimalPlaces);
  
  return `${wholePart.toString()}.${decimalPart}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString();
}

export function formatPublicKey(pubkey: string): string {
  if (pubkey.length <= 12) return pubkey;
  return `${pubkey.slice(0, 4)}...${pubkey.slice(-4)}`;
}

/**
 * Safely converts a BN to a number, handling values that exceed JavaScript's safe integer limit
 * @param bn - The BN value to convert
 * @returns The number value (may lose precision for very large values)
 */
export function safeBNToNumber(bn: BN): number {
  // Check if the value is within JavaScript's safe integer range
  const MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER; // 2^53 - 1
  if (bn.gt(new BN(MAX_SAFE_INTEGER.toString()))) {
    // For very large values, use string conversion (may lose precision)
    return parseFloat(bn.toString());
  }
  return bn.toNumber();
}

export function secondsToDays(seconds: number): number {
  return Math.round(seconds / SECONDS_PER_DAY);
}

export function formatDuration(days: number): string {
  if (days === 0) return 'None';
  if (days === 1) return '1 day';
  if (days < 7) return `${days} days`;
  const weeks = Math.floor(days / 7);
  const remainingDays = days % 7;
  if (remainingDays === 0) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  return `${weeks}w ${remainingDays}d`;
}

export function decodeName(nameBytes: Uint8Array): string {
  const decoder = new TextDecoder();
  const fullString = decoder.decode(nameBytes);
  // Trim null characters
  const trimmed = fullString.replace(/\0/g, '').trim();
  return trimmed || 'Unnamed';
}

