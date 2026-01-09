/**
 * Kamino adapter refresh helper functions
 * 
 * This module provides functions to build Scope RefreshPriceList and Kamino reserve refresh instructions.
 * It mirrors the Rust implementation in utils/src/refresh.rs.
 * 
 * IMPORTANT: The refresh transaction structure MUST be:
 * 1. Update ScopePrices for both collateral_reserve and principal_reserve (MANDATORY)
 * 2. Refresh Kamino collateral_reserve
 * 3. Refresh Kamino principal_reserve
 * 4. Refresh Kamino Adapter states
 * 5. Refresh Korm's Pool
 */

import { Connection, PublicKey, SYSVAR_INSTRUCTIONS_PUBKEY, TransactionInstruction } from '@solana/web3.js';
import bs58 from 'bs58';

// Constants
const KAMINO_LENDING_PROGRAM_ID = new PublicKey('KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD');
const SCOPE_PROGRAM_ID = new PublicKey('HFn8GnPADiny6XqUoWE8uRPPxb29ikn4yTuPa9MF2fWJ');

// RefreshReserve instruction discriminator: SHA-256("global:refresh_reserve")[0..8]
const REFRESH_RESERVE_DISCRIMINATOR = Buffer.from([0x02, 0xda, 0x8a, 0xeb, 0x4f, 0xc9, 0x19, 0x66]);

// Scope RefreshPriceList instruction discriminator: SHA-256("global:refresh_price_list")[0..8]
const SCOPE_REFRESH_PRICE_LIST_DISCRIMINATOR = Buffer.from([0x53, 0xba, 0xcf, 0x83, 0xcb, 0xfe, 0xc6, 0x82]);

// OracleTwaps account discriminator: [192, 139, 27, 250, 53, 166, 101, 61]
const ORACLE_TWAPS_DISCRIMINATOR = Buffer.from([0xc0, 0x8b, 0x1b, 0xfa, 0x35, 0xa6, 0x65, 0x3d]);

// Reserve structure offsets (from programs/adapters/kamino/src/processor/mod.rs)
const RESERVE_DISCRIMINATOR_SIZE = 8;
const RESERVE_VERSION_OFFSET = RESERVE_DISCRIMINATOR_SIZE; // 8
const RESERVE_LAST_UPDATE_OFFSET = RESERVE_VERSION_OFFSET + 8; // 16
const RESERVE_LENDING_MARKET_OFFSET = RESERVE_LAST_UPDATE_OFFSET + 16; // 32
const RESERVE_FARM_COLLATERAL_OFFSET = RESERVE_LENDING_MARKET_OFFSET + 32; // 64
const RESERVE_FARM_DEBT_OFFSET = RESERVE_FARM_COLLATERAL_OFFSET + 32; // 96
const RESERVE_LIQUIDITY_OFFSET = RESERVE_FARM_DEBT_OFFSET + 32; // 128
const RESERVE_LIQUIDITY_SIZE = 1232;
const RESERVE_LIQUIDITY_PADDING_SIZE = 1200; // [u64; 150] = 1200 bytes
const RESERVE_COLLATERAL_OFFSET = RESERVE_LIQUIDITY_OFFSET + RESERVE_LIQUIDITY_SIZE + RESERVE_LIQUIDITY_PADDING_SIZE; // 2560
const RESERVE_COLLATERAL_SIZE = 1232;
const RESERVE_COLLATERAL_PADDING_SIZE = 1200; // [u64; 150] = 1200 bytes
const _RESERVE_CONFIG_OFFSET = RESERVE_COLLATERAL_OFFSET + RESERVE_COLLATERAL_SIZE + RESERVE_COLLATERAL_PADDING_SIZE; // 4992

// ReserveConfig structure offsets (calculated from actual Reserve account data)
// Based on finding scope price feed at offset 5112 (120 bytes from config start at 4992):
// - ReserveConfig starts at offset 4992
// - scope_configuration.price_feed is at offset 5112 (absolute) = 120 bytes from config start
// 
// TokenInfo structure offsets (relative to tokenInfo start):
// name ([u8; 32]) = 32 bytes
// heuristic (PriceHeuristic: 3 * u64 = 24 bytes) = 24 bytes
// maxTwapDivergenceBps (u64) = 8 bytes
// maxAgePriceSeconds (u64) = 8 bytes
// maxAgeTwapSeconds (u64) = 8 bytes
// scopeConfiguration (ScopeConfiguration) starts at: 32 + 24 + 8 + 8 + 8 = 80 bytes
// scopeConfiguration.priceFeed (Pubkey) is at offset 0 within ScopeConfiguration = 80 bytes from tokenInfo start
//
// So: config_start + tokenInfo_offset + 80 = 5112
// Therefore: tokenInfo_offset = 5112 - 4992 - 80 = 40 bytes from config start
//
// Direct offset to scope_configuration.price_feed:
const SCOPE_PRICE_FEED_OFFSET = 5112; // Absolute offset in Reserve account




/**
 * Finds the offset of a specific pubkey in Reserve account data.
 * This is a debugging function to find the exact location of scope_configuration.price_feed.
 * 
 * @param reserveData - Raw Reserve account data (Buffer)
 * @param targetPubkey - The pubkey to search for
 * @returns Array of offsets where the pubkey was found
 */
function _findPubkeyOffset(reserveData: Buffer, targetPubkey: PublicKey): number[] {
  const targetBytes = targetPubkey.toBytes();
  const offsets: number[] = [];
  
  for (let offset = 0; offset <= reserveData.length - 32; offset += 1) {
    const slice = reserveData.slice(offset, offset + 32);
    if (Buffer.compare(slice, targetBytes) === 0) {
      offsets.push(offset);
    }
  }
  
  return offsets;
}

/**
 * Extracts scope price feed from Reserve account using manual Borsh deserialization.
 * Uses the exact offset found: 5112 (120 bytes from config start at 4992).
 * 
 * @param reserveData - Raw Reserve account data (Buffer)
 * @returns Scope price feed Pubkey or null if not found/default
 */
function extractScopePriceFeedManually(reserveData: Buffer): PublicKey | null {
  try {
    // Verify account is large enough
    if (reserveData.length < SCOPE_PRICE_FEED_OFFSET + 32) {
      console.warn(`[extractScopePriceFeedManually] Reserve account too small: ${reserveData.length} bytes, need at least ${SCOPE_PRICE_FEED_OFFSET + 32}`);
      return null;
    }

    // Read scope price feed directly from known offset
    const scopePriceFeedBytes = reserveData.slice(SCOPE_PRICE_FEED_OFFSET, SCOPE_PRICE_FEED_OFFSET + 32);
    const scopePriceFeed = new PublicKey(scopePriceFeedBytes);
    
    // Check if it's default (Scope not enabled)
    if (scopePriceFeed.equals(PublicKey.default)) {
      console.log('[extractScopePriceFeedManually] Scope price feed is default (Scope oracle not enabled)');
      return null;
    }
    
    console.log(`[extractScopePriceFeedManually] ✅ Extracted scope price feed from offset ${SCOPE_PRICE_FEED_OFFSET}: ${scopePriceFeed.toString()}`);
    return scopePriceFeed;
  } catch (error) {
    console.warn('[extractScopePriceFeedManually] Error in manual extraction:', error);
    return null;
  }
}

/**
 * Finds OracleTwaps account by searching Scope program accounts.
 * This matches the Rust implementation in utils/src/refresh.rs:404-438
 * 
 * @param connection - Solana RPC connection
 * @param scopePriceFeed - OraclePrices account pubkey
 * @returns OracleTwaps account pubkey or null if not found
 */
async function findOracleTwaps(
  connection: Connection,
  scopePriceFeed: PublicKey,
): Promise<PublicKey | null> {
  try {
    console.log(`[findOracleTwaps] Searching for OracleTwaps with OraclePrices: ${scopePriceFeed.toString()}`);
    console.log(`[findOracleTwaps] Using discriminator: ${Array.from(ORACLE_TWAPS_DISCRIMINATOR).map(b => '0x' + b.toString(16).padStart(2, '0')).join(' ')}`);
    
    const scopePriceFeedBytes = scopePriceFeed.toBytes();
    
    // Match Rust's approach: use base58-encoded bytes for memcmp filters
    // Rust: Memcmp::new_raw_bytes() -> Rust SDK converts to base58 for RPC
    // The memcmp.bytes field must be base58-encoded string
    // The encoding parameter is for account data return format (base64 to match Rust)
    let accounts: readonly { pubkey: PublicKey; account: { data: Uint8Array } }[] = [];
    
    try {
      console.log('[findOracleTwaps] Strategy 1: Using getProgramAccounts with both filters (base58 for memcmp, base64 for data)...');
      
      // Convert raw bytes to base58 for memcmp filter (required by RPC)
      const discriminatorBase58 = bs58.encode(ORACLE_TWAPS_DISCRIMINATOR);
      const oraclePricesBase58 = bs58.encode(scopePriceFeedBytes);
      
      console.log(`[findOracleTwaps] Discriminator (8 bytes) -> base58: ${discriminatorBase58}`);
      console.log(`[findOracleTwaps] OraclePrices (32 bytes) -> base58: ${oraclePricesBase58}`);
      
      // Use Connection's getProgramAccounts - it handles base58 encoding correctly
      // encoding: 'base64' matches Rust's UiAccountEncoding::Base64
      accounts = await connection.getProgramAccounts(SCOPE_PROGRAM_ID, {
        filters: [
          {
            memcmp: {
              offset: 0,
              bytes: discriminatorBase58,
            },
          },
          {
            memcmp: {
              offset: 8,
              bytes: oraclePricesBase58,
            },
          },
        ],
        encoding: 'base64',
        commitment: 'confirmed',
      });
      
      console.log(`[findOracleTwaps] Strategy 1: Found ${accounts.length} account(s) with both filters`);
    } catch (error) {
      console.warn('[findOracleTwaps] Strategy 1 failed:', error);
    }
    
    // Strategy 2: If Strategy 1 returned 0 accounts, try with only discriminator filter
    if (accounts.length === 0) {
      try {
        console.log('[findOracleTwaps] Strategy 2: Trying discriminator-only filter...');
        const discriminatorBase58 = bs58.encode(ORACLE_TWAPS_DISCRIMINATOR);
        
        const accountsWithDiscriminator = await connection.getProgramAccounts(SCOPE_PROGRAM_ID, {
          filters: [
            {
              memcmp: {
                offset: 0,
                bytes: discriminatorBase58,
              },
            },
          ],
          encoding: 'base64',
          commitment: 'confirmed',
        });
        
        console.log(`[findOracleTwaps] Strategy 2: Found ${accountsWithDiscriminator.length} account(s) with discriminator`);
        
        // Filter manually by oracle_prices field
        for (const account of accountsWithDiscriminator) {
          const accountData = Buffer.from(account.account.data);
          if (accountData.length >= 40) {
            const discriminator = accountData.slice(0, 8);
            if (discriminator.equals(ORACLE_TWAPS_DISCRIMINATOR)) {
              const oraclePricesBytes = accountData.slice(8, 40);
              if (oraclePricesBytes.equals(Buffer.from(scopePriceFeedBytes))) {
                const oracleTwapsPubkey = account.pubkey;
                console.log(`[findOracleTwaps] ✅ Strategy 2: Found OracleTwaps via manual filtering: ${oracleTwapsPubkey.toString()}`);
                return oracleTwapsPubkey;
              } else {
                const foundOraclePrices = new PublicKey(oraclePricesBytes);
                console.log(`[findOracleTwaps] Account ${account.pubkey.toString()} has wrong oracle_prices: expected ${scopePriceFeed.toString()}, found ${foundOraclePrices.toString()}`);
              }
            }
          }
        }
        
        if (accountsWithDiscriminator.length > 0) {
          console.warn(`[findOracleTwaps] Strategy 2: Found ${accountsWithDiscriminator.length} OracleTwaps account(s) but none matched oracle_prices ${scopePriceFeed.toString()}`);
        }
      } catch (error) {
        console.error('[findOracleTwaps] Strategy 2 failed:', error);
      }
    }
    
    // Strategy 3: Verify accounts from Strategy 1
    if (accounts.length > 0) {
      for (const account of accounts) {
        const accountData = Buffer.from(account.account.data);
        if (accountData.length >= 40) {
          // Check discriminator
          const discriminator = accountData.slice(0, 8);
          if (discriminator.equals(ORACLE_TWAPS_DISCRIMINATOR)) {
            // Check oracle_prices field at offset 8
            const oraclePricesBytes = accountData.slice(8, 40);
            if (oraclePricesBytes.equals(Buffer.from(scopePriceFeedBytes))) {
              const oracleTwapsPubkey = account.pubkey;
              console.log(`[findOracleTwaps] ✅ Strategy 1/3: Found verified OracleTwaps: ${oracleTwapsPubkey.toString()}`);
              return oracleTwapsPubkey;
            } else {
              const foundOraclePrices = new PublicKey(oraclePricesBytes);
              console.log(`[findOracleTwaps] Account ${account.pubkey.toString()} has wrong oracle_prices: expected ${scopePriceFeed.toString()}, found ${foundOraclePrices.toString()}`);
            }
          } else {
            console.log(`[findOracleTwaps] Account ${account.pubkey.toString()} has wrong discriminator`);
          }
        }
      }
      
      console.warn(`[findOracleTwaps] ⚠️ Found ${accounts.length} account(s) but none matched both filters`);
    }
    
    // Strategy 4: Last resort - try to verify RPC supports getProgramAccounts at all
    if (accounts.length === 0) {
      try {
        console.log('[findOracleTwaps] Strategy 4: Testing if RPC supports getProgramAccounts...');
        const testAccounts = await connection.getProgramAccounts(SCOPE_PROGRAM_ID, {
          filters: [],
          commitment: 'confirmed',
          dataSlice: { offset: 0, length: 8 }, // Only fetch first 8 bytes to save bandwidth
        });
        console.log(`[findOracleTwaps] Strategy 4: RPC supports getProgramAccounts, found ${testAccounts.length} total accounts in Scope program`);
        
        if (testAccounts.length === 0) {
          console.warn('[findOracleTwaps] ⚠️ RPC returned 0 accounts for Scope program - this might indicate an RPC issue or the program has no accounts');
        }
      } catch (error) {
        console.error('[findOracleTwaps] Strategy 4 failed - RPC might not support getProgramAccounts:', error);
      }
    }
    
    console.warn(`[findOracleTwaps] ❌ All strategies failed - OracleTwaps account not found for OraclePrices ${scopePriceFeed.toString()}`);
    return null;
  } catch (error) {
    console.error('[findOracleTwaps] Error finding OracleTwaps:', error);
    return null;
  }
}

/**
 * Parses OracleMappings to find valid token indices and price source accounts.
 * This matches the Rust implementation in utils/src/refresh.rs:453-468
 * 
 * @param oracleMappingsData - Raw OracleMappings account data
 * @returns Array of { tokenIndex, priceSourceAccount } or empty if none found
 */
function parseOracleMappings(
  oracleMappingsData: Buffer,
): Array<{ tokenIndex: number; priceSourceAccount: PublicKey }> {
  const results: Array<{ tokenIndex: number; priceSourceAccount: PublicKey }> = [];
  
  try {
    // OracleMappings structure (from scope-interface):
    // - discriminator: 8 bytes (offset 0-7) - if account data includes it
    // - price_info_accounts: [Pubkey; 512] (starts at offset 8 after discriminator, or 0 if no discriminator)
    // 
    // When we get account data from getAccountInfo, it includes the discriminator.
    // So: offset 0-7 = discriminator, offset 8+ = price_info_accounts array
    
    // Check if account data starts with discriminator
    // OracleMappings discriminator: [40, 244, 110, 80, 255, 214, 243, 188]
    const ORACLE_MAPPINGS_DISCRIMINATOR = Buffer.from([0x28, 0xf4, 0x6e, 0x50, 0xff, 0xd6, 0xf3, 0xbc]);
    const hasDiscriminator = oracleMappingsData.length >= 8 && 
                             oracleMappingsData.slice(0, 8).equals(ORACLE_MAPPINGS_DISCRIMINATOR);
    
    const priceInfoAccountsStart = hasDiscriminator ? 8 : 0;
    
    // Check first 10 tokens (matching Rust code)
    for (let tokenIdx = 0; tokenIdx < 10; tokenIdx++) {
      const offset = priceInfoAccountsStart + (tokenIdx * 32);
      if (offset + 32 <= oracleMappingsData.length) {
        const accountBytes = oracleMappingsData.slice(offset, offset + 32);
        try {
          const priceSourceAccount = new PublicKey(accountBytes);
          if (!priceSourceAccount.equals(PublicKey.default)) {
            results.push({ tokenIndex: tokenIdx, priceSourceAccount });
            console.log(`[parseOracleMappings] Found valid token mapping: index ${tokenIdx}, price source: ${priceSourceAccount.toString()}`);
            // Only add the first valid token (matching Rust code behavior)
            break;
          }
        } catch {
          // Not a valid pubkey, continue
        }
      }
    }
  } catch (error) {
    console.warn('[parseOracleMappings] Error parsing OracleMappings:', error);
  }
  
  return results;
}

/**
 * Builds Scope RefreshPriceList instruction for a reserve.
 * This matches the Rust implementation in utils/src/refresh.rs:360-510
 * 
 * This is MANDATORY for both collateral_reserve and principal_reserve.
 * 
 * @param connection - Solana RPC connection
 * @param reservePubkey - Address of the Kamino Reserve account
 * @returns Promise resolving to RefreshPriceList instruction or null if Scope not enabled
 */
async function _buildScopeRefreshPriceListForReserve(
  connection: Connection,
  reservePubkey: PublicKey,
): Promise<TransactionInstruction | null> {
  try {
    // Load reserve account
    const reserveAccount = await connection.getAccountInfo(reservePubkey);
    if (!reserveAccount) {
      throw new Error(`Reserve account not found: ${reservePubkey.toString()}`);
    }

    const reserveData = Buffer.from(reserveAccount.data);
    
    // Extract scope price feed using manual Borsh deserialization
    console.log(`[buildScopeRefreshPriceListForReserve] Extracting scope price feed from Reserve ${reservePubkey.toString()} using manual extraction...`);
    let scopePriceFeed = extractScopePriceFeedManually(reserveData);
    
    if (scopePriceFeed && !scopePriceFeed.equals(PublicKey.default)) {
      // Verify it's actually an OraclePrices account
      try {
        const oraclePricesAccount = await connection.getAccountInfo(scopePriceFeed);
        if (oraclePricesAccount && oraclePricesAccount.data.length >= 40) {
          // Check for OraclePrices discriminator: [89, 128, 118, 221, 6, 72, 180, 146]
          const discriminator = Buffer.from([0x59, 0x80, 0x76, 0xdd, 0x06, 0x48, 0xb4, 0x92]);
          if (oraclePricesAccount.data.slice(0, 8).equals(discriminator)) {
            console.log(`[buildScopeRefreshPriceListForReserve] ✅ Verified scope price feed via manual parsing: ${scopePriceFeed.toString()}`);
          } else {
            console.warn('[buildScopeRefreshPriceListForReserve] ⚠️ Found pubkey but wrong discriminator');
            scopePriceFeed = null;
          }
        } else {
          console.warn('[buildScopeRefreshPriceListForReserve] ⚠️ Found pubkey but account not found or too small');
          scopePriceFeed = null;
        }
      } catch (error) {
        console.warn('[buildScopeRefreshPriceListForReserve] ⚠️ Error verifying found pubkey:', error);
        scopePriceFeed = null;
      }
    }

    // If still not found, this is a showstopper - throw error
    if (!scopePriceFeed || scopePriceFeed.equals(PublicKey.default)) {
      throw new Error(
        `Failed to extract scope price feed from Reserve account ${reservePubkey.toString()}. ` +
        `Manual Borsh parsing failed. ` +
        `This is a showstopper - cannot build Scope RefreshPriceList instruction.`
      );
    }

    // Load OraclePrices account (scope_price_feed is the OraclePrices account address)
    const oraclePricesAccount = await connection.getAccountInfo(scopePriceFeed);
    if (!oraclePricesAccount) {
      throw new Error(`OraclePrices account not found: ${scopePriceFeed.toString()}`);
    }

    // Parse OraclePrices to get oracle_mappings
    // OraclePrices structure: discriminator (8) + oracle_mappings (32) + prices array
    if (oraclePricesAccount.data.length < 40) {
      throw new Error('OraclePrices account too small');
    }
    
    const oracleMappingsPubkey = new PublicKey(oraclePricesAccount.data.slice(8, 40));
    
    // Load OracleMappings account
    const oracleMappingsAccount = await connection.getAccountInfo(oracleMappingsPubkey);
    if (!oracleMappingsAccount) {
      throw new Error(`OracleMappings account not found: ${oracleMappingsPubkey.toString()}`);
    }

    // Find OracleTwaps account (matching Rust implementation)
    const oracleTwapsPubkey = await findOracleTwaps(connection, scopePriceFeed);
    if (!oracleTwapsPubkey) {
      throw new Error(`Failed to find OracleTwaps for OraclePrices ${scopePriceFeed.toString()}`);
    }

    // Parse OracleMappings to find valid token indices and price source accounts
    const mappingsData = Buffer.from(oracleMappingsAccount.data);
    const tokenMappings = parseOracleMappings(mappingsData);
    
    if (tokenMappings.length === 0) {
      throw new Error('No valid token mappings found in OracleMappings');
    }

    // Use the first valid token (matching Rust code behavior)
    const { tokenIndex, priceSourceAccount } = tokenMappings[0];

    // Build RefreshPriceList instruction
    // Accounts: oracle_prices (writable), oracle_mappings, oracle_twaps, instruction_sysvar, trailing_accounts...
    // Instruction data: discriminator (8) + tokens: Vec<u16> (4 bytes for length + 2 bytes per token)
    const instructionData = Buffer.concat([
      SCOPE_REFRESH_PRICE_LIST_DISCRIMINATOR,
      Buffer.from([1, 0, 0, 0]), // tokens length: 1 (u32 little-endian for Vec length)
      Buffer.from([tokenIndex & 0xff, (tokenIndex >> 8) & 0xff]), // tokens[0] (u16 little-endian)
    ]);

    const instruction = new TransactionInstruction({
      programId: SCOPE_PROGRAM_ID,
      keys: [
        { pubkey: scopePriceFeed, isSigner: false, isWritable: true }, // oracle_prices (writable)
        { pubkey: oracleMappingsPubkey, isSigner: false, isWritable: false }, // oracle_mappings (readonly)
        { pubkey: oracleTwapsPubkey, isSigner: false, isWritable: true }, // oracle_twaps (writable - will be updated if TWAP is enabled)
        { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false }, // instruction_sysvar (readonly)
        { pubkey: priceSourceAccount, isSigner: false, isWritable: false }, // trailing account (price source, readonly)
      ],
      data: instructionData,
    });

    console.log(`[buildScopeRefreshPriceListForReserve] ✅ Built Scope RefreshPriceList for reserve ${reservePubkey.toString()}, token index ${tokenIndex}, scope price feed: ${scopePriceFeed.toString()}`);
    return instruction;
  } catch (error) {
    console.error(`[buildScopeRefreshPriceListForReserve] ❌ Error building Scope refresh for reserve ${reservePubkey.toString()}:`, error);
    throw error; // Re-throw - this is a showstopper
  }
}

/**
 * Builds a SINGLE Scope RefreshPriceList instruction for the adapter.
 * 
 * This matches the Rust implementation in utils/src/refresh.rs:328-514
 * 
 * Both collateral and principal reserves typically use the same OraclePrices account,
 * so we build ONE instruction that can refresh multiple tokens.
 * 
 * @param connection - Solana RPC connection
 * @param adapterSpecializedState - Address of the KaminoAdapterState account
 * @returns Promise resolving to array with a single RefreshPriceList instruction or empty if Scope not enabled
 */
export async function buildScopeRefreshPriceListInstructions(
  connection: Connection,
  adapterSpecializedState: PublicKey,
): Promise<TransactionInstruction[]> {
  try {
    // Load Kamino adapter state to get reserves
    const kaminoStateAccount = await connection.getAccountInfo(adapterSpecializedState);
    if (!kaminoStateAccount || kaminoStateAccount.data.length < 168) {
      throw new Error('Invalid KaminoAdapterState account');
    }

    // Parse collateral_reserve and principal_reserve from KaminoAdapterState
    const collateralReserveBytes = kaminoStateAccount.data.slice(40, 72);
    const principalReserveBytes = kaminoStateAccount.data.slice(72, 104);
    const collateralReserve = new PublicKey(collateralReserveBytes);
    const principalReserve = new PublicKey(principalReserveBytes);

    console.log('[buildScopeRefreshPriceListInstructions] Checking both reserves for Scope oracle:', {
      collateral: collateralReserve.toString(),
      principal: principalReserve.toString(),
    });

    // Check both reserves for Scope oracle
    // Matching Rust behavior: use the first non-default scope feed we find (collateral first, then principal)
    let scopePriceFeed: PublicKey | null = null;
    
    // Try collateral_reserve first (matching Rust behavior)
    try {
      const collateralScopeFeed = await extractScopePriceFeedFromReserve(connection, collateralReserve);
      if (collateralScopeFeed && !collateralScopeFeed.equals(PublicKey.default)) {
        scopePriceFeed = collateralScopeFeed;
        console.log('[buildScopeRefreshPriceListInstructions] Found Scope oracle in collateral_reserve:', collateralScopeFeed.toString());
      }
    } catch (error) {
      console.warn('[buildScopeRefreshPriceListInstructions] Failed to extract scope feed from collateral_reserve:', error);
    }
    
    // If collateral doesn't have Scope, try principal_reserve
    if (!scopePriceFeed || scopePriceFeed.equals(PublicKey.default)) {
      try {
        const principalScopeFeed = await extractScopePriceFeedFromReserve(connection, principalReserve);
        if (principalScopeFeed && !principalScopeFeed.equals(PublicKey.default)) {
          scopePriceFeed = principalScopeFeed;
          console.log('[buildScopeRefreshPriceListInstructions] Found Scope oracle in principal_reserve:', principalScopeFeed.toString());
        }
      } catch (error) {
        console.warn('[buildScopeRefreshPriceListInstructions] Failed to extract scope feed from principal_reserve:', error);
      }
    }

    // If no Scope oracle found, return empty array
    if (!scopePriceFeed || scopePriceFeed.equals(PublicKey.default)) {
      console.log('[buildScopeRefreshPriceListInstructions] No Scope oracle enabled in either reserve');
      return [];
    }

    // Load OraclePrices account
    const oraclePricesAccount = await connection.getAccountInfo(scopePriceFeed);
    if (!oraclePricesAccount) {
      throw new Error(`OraclePrices account not found: ${scopePriceFeed.toString()}`);
    }

    // Parse OraclePrices to get oracle_mappings
    if (oraclePricesAccount.data.length < 40) {
      throw new Error('OraclePrices account too small');
    }
    
    const oracleMappingsPubkey = new PublicKey(oraclePricesAccount.data.slice(8, 40));
    
    // Load OracleMappings account
    const oracleMappingsAccount = await connection.getAccountInfo(oracleMappingsPubkey);
    if (!oracleMappingsAccount) {
      throw new Error(`OracleMappings account not found: ${oracleMappingsPubkey.toString()}`);
    }

    // Find OracleTwaps account
    const oracleTwapsPubkey = await findOracleTwaps(connection, scopePriceFeed);
    if (!oracleTwapsPubkey) {
      throw new Error(`Failed to find OracleTwaps for OraclePrices ${scopePriceFeed.toString()}`);
    }

    // Parse OracleMappings to find valid token indices (check first 10 tokens, matching Rust)
    const mappingsData = Buffer.from(oracleMappingsAccount.data);
    const tokenMappings = parseOracleMappings(mappingsData);
    
    if (tokenMappings.length === 0) {
      console.warn('[buildScopeRefreshPriceListInstructions] No valid token mappings found in OracleMappings');
      return [];
    }

    // Build instruction data: discriminator + tokens Vec<u16>
    // For now, use only the first valid token (matching Rust behavior)
    // TODO: Could potentially add multiple tokens if both reserves use different token indices
    const { tokenIndex, priceSourceAccount } = tokenMappings[0];
    
    const instructionData = Buffer.concat([
      SCOPE_REFRESH_PRICE_LIST_DISCRIMINATOR,
      Buffer.from([1, 0, 0, 0]), // tokens length: 1 (u32 little-endian for Vec length)
      Buffer.from([tokenIndex & 0xff, (tokenIndex >> 8) & 0xff]), // tokens[0] (u16 little-endian)
    ]);

    const instruction = new TransactionInstruction({
      programId: SCOPE_PROGRAM_ID,
      keys: [
        { pubkey: scopePriceFeed, isSigner: false, isWritable: true }, // oracle_prices (writable)
        { pubkey: oracleMappingsPubkey, isSigner: false, isWritable: false }, // oracle_mappings (readonly)
        { pubkey: oracleTwapsPubkey, isSigner: false, isWritable: true }, // oracle_twaps (writable)
        { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false }, // instruction_sysvar (readonly)
        { pubkey: priceSourceAccount, isSigner: false, isWritable: false }, // trailing account (price source, readonly)
      ],
      data: instructionData,
    });

    console.log(`[buildScopeRefreshPriceListInstructions] ✅ Built SINGLE Scope RefreshPriceList instruction for token index ${tokenIndex}, scope price feed: ${scopePriceFeed.toString()}`);
    return [instruction];
  } catch (error) {
    console.error('[buildScopeRefreshPriceListInstructions] Error building Scope refresh instruction:', error);
    throw error;
  }
}

/**
 * Helper function to extract scope price feed from a reserve account.
 * This is used by buildScopeRefreshPriceListInstructions to check both reserves.
 * Uses manual extraction only (no Anchor deserialization).
 */
async function extractScopePriceFeedFromReserve(
  connection: Connection,
  reservePubkey: PublicKey,
): Promise<PublicKey | null> {
  try {
    const reserveAccount = await connection.getAccountInfo(reservePubkey);
    if (!reserveAccount) {
      return null;
    }

    const reserveData = Buffer.from(reserveAccount.data);
    const scopePriceFeed = extractScopePriceFeedManually(reserveData);
    
    return scopePriceFeed && !scopePriceFeed.equals(PublicKey.default) ? scopePriceFeed : null;
  } catch (error) {
    console.warn(`[extractScopePriceFeedFromReserve] Error extracting scope feed from reserve ${reservePubkey.toString()}:`, error);
    return null;
  }
}

/**
 * Parses oracle accounts from a Reserve account.
 * Uses manual extraction only (no Anchor deserialization).
 * 
 * @param connection - Solana RPC connection
 * @param reservePubkey - Reserve account pubkey
 * @returns Object with oracle accounts or null if parsing fails
 */
async function parseOracleAccountsFromReserve(
  connection: Connection,
  reservePubkey: PublicKey,
): Promise<{
  pythOracle: PublicKey | null;
  switchboardPriceOracle: PublicKey | null;
  switchboardTwapOracle: PublicKey | null;
  scopePrices: PublicKey | null;
} | null> {
  try {
    const reserveAccount = await connection.getAccountInfo(reservePubkey);
    if (!reserveAccount) {
      return null;
    }

    const reserveData = Buffer.from(reserveAccount.data);
    
    // Extract scopePrices using manual extraction
    const scopePrices = extractScopePriceFeedManually(reserveData);
    
    // For now, we only extract scopePrices since that's what we need for RefreshReserve
    // Other oracles (Pyth, Switchboard) are not currently extracted manually
    // They would need manual offset extraction if needed in the future
    return {
      pythOracle: null, // TODO: Extract manually if needed
      switchboardPriceOracle: null, // TODO: Extract manually if needed
      switchboardTwapOracle: null, // TODO: Extract manually if needed
      scopePrices: scopePrices && !scopePrices.equals(PublicKey.default) ? scopePrices : null,
    };
  } catch (error) {
    console.warn('[parseOracleAccountsFromReserve] Manual extraction failed:', error);
    return null;
  }
}

/**
 * Builds Kamino reserve refresh instructions for both collateral and principal reserves.
 * 
 * @param connection - Solana RPC connection
 * @param adapterSpecializedState - Address of the KaminoAdapterState account
 * @returns Promise resolving to array of RefreshReserve instructions (one for collateral, one for principal)
 */
export async function buildKaminoReserveRefreshInstructions(
  connection: Connection,
  adapterSpecializedState: PublicKey,
): Promise<TransactionInstruction[]> {
  // Load Kamino adapter state
  const kaminoStateAccount = await connection.getAccountInfo(adapterSpecializedState);
  if (!kaminoStateAccount || kaminoStateAccount.data.length < 168) {
    throw new Error('Invalid KaminoAdapterState account');
  }

  // Parse collateral_reserve and principal_reserve
  const collateralReserveBytes = kaminoStateAccount.data.slice(40, 72);
  const principalReserveBytes = kaminoStateAccount.data.slice(72, 104);
  const collateralReserve = new PublicKey(collateralReserveBytes);
  const principalReserve = new PublicKey(principalReserveBytes);

  // Load both reserves to get oracle accounts and lending market
  const [collateralReserveAccount, principalReserveAccount] = await Promise.all([
    connection.getAccountInfo(collateralReserve),
    connection.getAccountInfo(principalReserve),
  ]);

  if (!collateralReserveAccount || !principalReserveAccount) {
    throw new Error('Failed to load Kamino reserve accounts');
  }

  // Helper to get oracle account (use placeholder if default)
  const getOracleAccount = (oraclePubkey: PublicKey | null, placeholder: PublicKey): PublicKey => {
    if (!oraclePubkey || oraclePubkey.equals(PublicKey.default)) {
      return placeholder;
    }
    return oraclePubkey;
  };

  const oraclePlaceholder = KAMINO_LENDING_PROGRAM_ID;
  // Scope placeholder (matching Rust: "3NJYftD5sjVfxSnUdZ1wVML8f3aC6mp1CXCL6L7TnU8C")
  // Note: This is the old Scope program ID, used as placeholder when scope_prices is default
  const scopePlaceholder = new PublicKey('3NJYftD5sjVfxSnUdZ1wVML8f3aC6mp1CXCL6L7TnU8C');

  // Parse lending_market from reserve account
  // Reserve structure:
  // - discriminator: 8 bytes (offset 0-7)
  // - version: u64 (8 bytes, offset 8-15)
  // - last_update: LastUpdate (16 bytes, offset 16-31)
  // - lending_market: Pubkey (32 bytes, offset 32-63)
  let lendingMarket: PublicKey;
  try {
    if (collateralReserveAccount.data.length >= 64) {
      const lendingMarketBytes = collateralReserveAccount.data.slice(32, 64);
      lendingMarket = new PublicKey(lendingMarketBytes);
      
      if (lendingMarket.equals(PublicKey.default)) {
        throw new Error('lending_market is default pubkey - parsing may be incorrect');
      }
    } else {
      throw new Error('Reserve account too small');
    }
  } catch (error) {
    throw new Error(`Failed to parse lending_market from reserve: ${error}`);
  }

  // Parse oracle accounts from both reserves
  const [collateralOracleAccounts, principalOracleAccounts] = await Promise.all([
    parseOracleAccountsFromReserve(connection, collateralReserve),
    parseOracleAccountsFromReserve(connection, principalReserve),
  ]);

  // Log extracted scope_prices for debugging
  console.log('[buildKaminoReserveRefreshInstructions] Extracted scope_prices:', {
    collateral: collateralOracleAccounts?.scopePrices?.toString() || 'null/default',
    principal: principalOracleAccounts?.scopePrices?.toString() || 'null/default',
  });

  const instructions: TransactionInstruction[] = [];

  // Build RefreshReserve instruction for collateral_reserve
  const refreshCollateralInstruction = new TransactionInstruction({
    programId: KAMINO_LENDING_PROGRAM_ID,
    keys: [
      { pubkey: collateralReserve, isSigner: false, isWritable: true },
      { pubkey: lendingMarket, isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(collateralOracleAccounts?.pythOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(collateralOracleAccounts?.switchboardPriceOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(collateralOracleAccounts?.switchboardTwapOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(collateralOracleAccounts?.scopePrices || null, scopePlaceholder), isSigner: false, isWritable: false },
    ],
    data: REFRESH_RESERVE_DISCRIMINATOR,
  });
  instructions.push(refreshCollateralInstruction);

  // Build RefreshReserve instruction for principal_reserve
  const refreshPrincipalInstruction = new TransactionInstruction({
    programId: KAMINO_LENDING_PROGRAM_ID,
    keys: [
      { pubkey: principalReserve, isSigner: false, isWritable: true },
      { pubkey: lendingMarket, isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(principalOracleAccounts?.pythOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(principalOracleAccounts?.switchboardPriceOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(principalOracleAccounts?.switchboardTwapOracle || null, oraclePlaceholder), isSigner: false, isWritable: false },
      { pubkey: getOracleAccount(principalOracleAccounts?.scopePrices || null, scopePlaceholder), isSigner: false, isWritable: false },
    ],
    data: REFRESH_RESERVE_DISCRIMINATOR,
  });
  instructions.push(refreshPrincipalInstruction);

  console.log('[buildKaminoReserveRefreshInstructions] Built', instructions.length, 'reserve refresh instructions');
  
  return instructions;
}
