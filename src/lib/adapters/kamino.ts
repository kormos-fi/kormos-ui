/**
 * Kamino adapter remaining accounts helper functions
 * 
 * This module provides functions to get remaining accounts for Kamino adapter operations.
 * It mirrors the Rust utils/src/remaining_accounts/kamino.rs implementation.
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { StepKind, AccountMeta } from './types';

// Constants
const KAMINO_LENDING_PROGRAM_ID = new PublicKey('KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD');
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const SYSVAR_INSTRUCTIONS_ID = new PublicKey('Sysvar1nstructions1111111111111111111111111');

// Reserve structure offsets (from kamino_refresh.ts)
const RESERVE_LENDING_MARKET_OFFSET = 32; // lending_market is at offset 32
const RESERVE_LIQUIDITY_OFFSET = 128;
const RESERVE_LIQUIDITY_MINT_OFFSET = RESERVE_LIQUIDITY_OFFSET; // mint_pubkey is first field in Liquidity
const RESERVE_LIQUIDITY_SUPPLY_VAULT_OFFSET = RESERVE_LIQUIDITY_OFFSET + 32; // supply_vault is second field

/**
 * Derives lending_market_authority PDA
 * Seeds: [b"lma", lending_market.as_ref()]
 */
function deriveLendingMarketAuthority(lendingMarket: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('lma'), lendingMarket.toBuffer()],
    KAMINO_LENDING_PROGRAM_ID
  );
  return pda;
}

/**
 * Derives reserve_collateral_mint PDA
 * Seeds: [b"reserve_coll_mint", lending_market.as_ref(), reserve_liquidity_mint.as_ref()]
 */
function deriveReserveCollateralMint(lendingMarket: PublicKey, reserveLiquidityMint: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from('reserve_coll_mint'),
      lendingMarket.toBuffer(),
      reserveLiquidityMint.toBuffer(),
    ],
    KAMINO_LENDING_PROGRAM_ID
  );
  return pda;
}

/**
 * Returns remaining accounts for Kamino adapter operations.
 * 
 * @param connection - Solana RPC connection
 * @param stepKind - Type of operation (DEPOSIT, WITHDRAW, etc.)
 * @param adapterCommonState - Pubkey of the adapter common state account
 * @param adapterSpecializedState - Pubkey of the adapter specialized state account
 * @param kormAuthority - Optional korm authority PDA
 * @param position - Optional position (obligation) address
 * @returns Promise resolving to array of AccountMeta with correct mutability flags
 */
export async function kaminoRemainingAccounts(
  connection: Connection,
  stepKind: StepKind,
  adapterCommonState: PublicKey,
  adapterSpecializedState: PublicKey,
  kormAuthority?: PublicKey,
  position?: PublicKey,
): Promise<AccountMeta[]> {
  switch (stepKind) {
    case StepKind.DEPOSIT: {
      // Load KaminoAdapterState to get collateral_reserve
      const kaminoStateAccount = await connection.getAccountInfo(adapterSpecializedState);
      if (!kaminoStateAccount) {
        throw new Error('Failed to fetch KaminoAdapterState account');
      }
      
      if (kaminoStateAccount.data.length < 104) {
        throw new Error(`Invalid KaminoAdapterState account: got ${kaminoStateAccount.data.length} bytes, expected at least 104 bytes`);
      }
      
      // Parse collateral_reserve (offset 40, 32 bytes)
      const collateralReserveBytes = kaminoStateAccount.data.slice(40, 72);
      const collateralReserve = new PublicKey(collateralReserveBytes);
      
      // Load Reserve account
      const reserveAccount = await connection.getAccountInfo(collateralReserve);
      if (!reserveAccount) {
        throw new Error(`Failed to load Kamino Reserve account: ${collateralReserve.toString()}`);
      }
      
      const reserveData = Buffer.from(reserveAccount.data);
      
      // Extract lending_market (offset 32, 32 bytes)
      if (reserveData.length < RESERVE_LENDING_MARKET_OFFSET + 32) {
        throw new Error('Reserve account too small to read lending_market');
      }
      const lendingMarket = new PublicKey(reserveData.slice(RESERVE_LENDING_MARKET_OFFSET, RESERVE_LENDING_MARKET_OFFSET + 32));
      
      // Extract reserve_liquidity_mint (offset 128, 32 bytes)
      if (reserveData.length < RESERVE_LIQUIDITY_MINT_OFFSET + 32) {
        throw new Error('Reserve account too small to read reserve_liquidity_mint');
      }
      const reserveLiquidityMint = new PublicKey(reserveData.slice(RESERVE_LIQUIDITY_MINT_OFFSET, RESERVE_LIQUIDITY_MINT_OFFSET + 32));
      
      // Extract reserve_liquidity_supply (offset 160, 32 bytes)
      if (reserveData.length < RESERVE_LIQUIDITY_SUPPLY_VAULT_OFFSET + 32) {
        throw new Error('Reserve account too small to read reserve_liquidity_supply');
      }
      const reserveLiquiditySupply = new PublicKey(reserveData.slice(RESERVE_LIQUIDITY_SUPPLY_VAULT_OFFSET, RESERVE_LIQUIDITY_SUPPLY_VAULT_OFFSET + 32));
      
      // Derive PDAs
      const lendingMarketAuthority = deriveLendingMarketAuthority(lendingMarket);
      const reserveCollateralMint = deriveReserveCollateralMint(lendingMarket, reserveLiquidityMint);
      
      // Build remaining accounts vector matching Rust get_kamino_deposit_remaining_accounts
      // Order: [kamino_reserve (mut), kamino_lending_market, kamino_lending_market_authority, 
      //         reserve_liquidity_mint, reserve_liquidity_supply (mut), reserve_collateral_mint (mut),
      //         token_program, token_program_2022, instruction_sysvar_account, kamino_lending_program]
      return [
        { pubkey: collateralReserve, isSigner: false, isWritable: true }, // 0. kamino_reserve (mut)
        { pubkey: lendingMarket, isSigner: false, isWritable: false }, // 1. kamino_lending_market
        { pubkey: lendingMarketAuthority, isSigner: false, isWritable: false }, // 2. kamino_lending_market_authority
        { pubkey: reserveLiquidityMint, isSigner: false, isWritable: false }, // 3. reserve_liquidity_mint
        { pubkey: reserveLiquiditySupply, isSigner: false, isWritable: true }, // 4. reserve_liquidity_supply (mut)
        { pubkey: reserveCollateralMint, isSigner: false, isWritable: true }, // 5. reserve_collateral_mint (mut)
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // 6. token_program
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // 7. token_program_2022 (using classic Token)
        { pubkey: SYSVAR_INSTRUCTIONS_ID, isSigner: false, isWritable: false }, // 8. instruction_sysvar_account
        { pubkey: KAMINO_LENDING_PROGRAM_ID, isSigner: false, isWritable: false }, // 9. kamino_lending_program
      ];
    }

    case StepKind.WITHDRAW: {
      // Withdraw uses the same accounts as Deposit
      return kaminoRemainingAccounts(connection, StepKind.DEPOSIT, adapterCommonState, adapterSpecializedState, kormAuthority, position);
    }

    case StepKind.LOCK:
    case StepKind.UNLOCK: {
      // These operations use defined accounts in Context, not remaining_accounts
      return [];
    }

    case StepKind.LOCK_TO_POSITION:
    case StepKind.UNLOCK_FROM_POSITION:
    case StepKind.BORROW:
    case StepKind.REPAY: {
      // These operations may need variable remaining accounts from the obligation
      throw new Error(`Kamino adapter operation ${StepKind[stepKind]} remaining accounts not yet fully implemented in web app`);
    }

    default: {
      throw new Error(`Unsupported step kind for Kamino adapter: ${stepKind}`);
    }
  }
}

