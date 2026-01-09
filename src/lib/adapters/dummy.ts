/**
 * Dummy adapter remaining accounts helper functions
 * 
 * This module provides functions to get remaining accounts for Dummy adapter operations.
 * It mirrors the Rust utils/src/remaining_accounts/dummy.rs implementation.
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';
import { SYSVAR_INSTRUCTIONS_PUBKEY } from '@solana/web3.js';
import { StepKind, AccountMeta } from './types';

/**
 * Returns remaining accounts for Dummy adapter operations.
 * 
 * @param connection - Solana RPC connection
 * @param stepKind - Type of operation (DEPOSIT, WITHDRAW, etc.)
 * @param adapterCommonState - Pubkey of the adapter common state account
 * @param adapterSpecializedState - Pubkey of the adapter specialized state account
 * @param adapterProgramId - The Dummy adapter program ID
 * @returns Promise resolving to array of AccountMeta with correct mutability flags
 */
export async function dummyRemainingAccounts(
  connection: Connection,
  stepKind: StepKind,
  adapterCommonState: PublicKey,
  adapterSpecializedState: PublicKey,
  adapterProgramId: PublicKey,
): Promise<AccountMeta[]> {
  // Load adapter common state to get mints
  const adapterCommonAccount = await connection.getAccountInfo(adapterCommonState);
  if (!adapterCommonAccount) {
    throw new Error('Failed to fetch adapter_common_state account');
  }

  // Also get adapter_type for validation (at offset 12)
  const _adapterTypeByte = adapterCommonAccount.data[12];

  // Parse adapter common state
  // Structure (from Rust AdapterCommonState):
  // discriminator: [u8; 8] = 8 bytes (offset 0-7)
  // version: u8 = 1 byte (offset 8)
  // base_mint_decimals: u8 = 1 byte (offset 9)
  // asset_a_mint_decimals: u8 = 1 byte (offset 10)
  // asset_b_mint_decimals: u8 = 1 byte (offset 11)
  // adapter_type: u8 = 1 byte (offset 12)
  // deposit_time_kind: TimeKind (u8) = 1 byte (offset 13)
  // withdraw_time_kind: TimeKind (u8) = 1 byte (offset 14)
  // lock_time_kind: TimeKind (u8) = 1 byte (offset 15)
  // unlock_time_kind: TimeKind (u8) = 1 byte (offset 16)
  // borrow_time_kind: TimeKind (u8) = 1 byte (offset 17)
  // repay_time_kind: TimeKind (u8) = 1 byte (offset 18)
  // _pad1: [u8; 1] = 1 byte (offset 19)
  // max_slippage_micro_bps: u32 = 4 bytes (offset 20-23)
  // name: [u8; 128] = 128 bytes (offset 24-151)
  // base_mint: Pubkey = 32 bytes (offset 152-183)
  // asset_a_mint: Pubkey = 32 bytes (offset 184-215)
  // asset_b_mint: Pubkey = 32 bytes (offset 216-247)
  if (adapterCommonAccount.data.length < 248) {
    throw new Error('Adapter common state account data too small');
  }

  const baseMintBytes = adapterCommonAccount.data.slice(152, 184); // base_mint at offset 152
  const assetAMintBytes = adapterCommonAccount.data.slice(184, 216); // asset_a_mint at offset 184
  const assetBMintBytes = adapterCommonAccount.data.slice(216, 248); // asset_b_mint at offset 216

  const baseMint = new PublicKey(baseMintBytes);
  const _assetAMint = new PublicKey(assetAMintBytes);
  const _assetBMint = new PublicKey(assetBMintBytes);

  // Standard program accounts
  const tokenProgram = TOKEN_PROGRAM_ID;
  const tokenProgram2022 = TOKEN_2022_PROGRAM_ID;
  const instructionSysvar = SYSVAR_INSTRUCTIONS_PUBKEY;

  switch (stepKind) {
    case StepKind.DEPOSIT: {
      // From Korm CPI: 0=adapter_common_state, 1=specialized_state, 2=source_wallet, 3=destination_wallet, 4=source_authority, 5+=remaining
      // Dummy Deposit struct order: 0=adapter_common_state, 1=dummy_adapter_state, 2=source_wallet, 3=destination_wallet, 4=source_authority,
      //                            5=base_mint, 6=token_program, 7=token_program_2022, 8=liquidity_vault, 9=lp_mint, 10=dummy_authority, 11=instruction_sysvar_account
      // remaining_accounts start at struct index 5: base_mint, token_program, token_program_2022, liquidity_vault, lp_mint, dummy_authority, instruction_sysvar_account
      
      // Derive PDAs
      const [liquidityVault] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('liquidity_vault'),
          adapterSpecializedState.toBuffer(),
          baseMint.toBuffer(),
        ],
        adapterProgramId
      );
      const [lpMint] = PublicKey.findProgramAddressSync(
        [Buffer.from('lp_mint'), adapterSpecializedState.toBuffer()],
        adapterProgramId
      );
      const [dummyAuthority] = PublicKey.findProgramAddressSync(
        [Buffer.from('dummy')],
        adapterProgramId
      );

      return [
        { pubkey: baseMint.toString(), isSigner: false, isWritable: false }, // base_mint (readonly)
        { pubkey: tokenProgram.toString(), isSigner: false, isWritable: false }, // token_program (readonly)
        { pubkey: tokenProgram2022.toString(), isSigner: false, isWritable: false }, // token_program_2022 (readonly)
        { pubkey: liquidityVault.toString(), isSigner: false, isWritable: true }, // liquidity_vault (mut)
        { pubkey: lpMint.toString(), isSigner: false, isWritable: true }, // lp_mint (mut)
        { pubkey: dummyAuthority.toString(), isSigner: false, isWritable: false }, // dummy_authority (readonly)
        { pubkey: instructionSysvar.toString(), isSigner: false, isWritable: false }, // instruction_sysvar_account (readonly)
      ];
    }

    case StepKind.WITHDRAW: {
      // From Korm CPI: 0=adapter_common_state, 1=specialized_state, 2=source_wallet, 3=destination_wallet, 4=source_authority, 5+=remaining
      // Dummy Withdraw struct order: 0=adapter_common_state, 1=dummy_adapter_state, 2=source_wallet, 3=destination_wallet, 4=source_authority,
      //                             5=base_mint, 6=liquidity_vault, 7=lp_mint, 8=dummy_authority, 9=token_program, 10=token_program_2022, 11=instruction_sysvar_account
      // remaining_accounts start at struct index 5: base_mint, liquidity_vault, lp_mint, dummy_authority, token_program, token_program_2022, instruction_sysvar_account
      // Note: The withdraw handler validates liquidity_vault using base_mint, so we must derive using base_mint
      
      const [liquidityVault] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('liquidity_vault'),
          adapterSpecializedState.toBuffer(),
          baseMint.toBuffer(),
        ],
        adapterProgramId
      );
      const [lpMint] = PublicKey.findProgramAddressSync(
        [Buffer.from('lp_mint'), adapterSpecializedState.toBuffer()],
        adapterProgramId
      );
      const [dummyAuthority] = PublicKey.findProgramAddressSync(
        [Buffer.from('dummy')],
        adapterProgramId
      );

      return [
        { pubkey: baseMint.toString(), isSigner: false, isWritable: false }, // base_mint (readonly)
        { pubkey: liquidityVault.toString(), isSigner: false, isWritable: true }, // liquidity_vault (mut)
        { pubkey: lpMint.toString(), isSigner: false, isWritable: true }, // lp_mint (mut)
        { pubkey: dummyAuthority.toString(), isSigner: false, isWritable: false }, // dummy_authority (readonly)
        { pubkey: tokenProgram.toString(), isSigner: false, isWritable: false }, // token_program (readonly)
        { pubkey: tokenProgram2022.toString(), isSigner: false, isWritable: false }, // token_program_2022 (readonly)
        { pubkey: instructionSysvar.toString(), isSigner: false, isWritable: false }, // instruction_sysvar_account (readonly)
      ];
    }

    case StepKind.LOCK:
    case StepKind.UNLOCK:
    case StepKind.LOCK_TO_POSITION:
    case StepKind.UNLOCK_FROM_POSITION:
    case StepKind.BORROW:
    case StepKind.REPAY: {
      // These operations are not yet implemented in the web app
      // but we provide the structure for future use
      throw new Error(`Dummy adapter operation ${StepKind[stepKind]} not yet implemented in web app`);
    }

    default: {
      throw new Error(`Unsupported step kind for Dummy adapter: ${stepKind}`);
    }
  }
}

