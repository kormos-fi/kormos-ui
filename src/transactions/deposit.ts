import { 
  Connection, 
  PublicKey, 
  TransactionInstruction, 
  Transaction,
  SystemProgram,
} from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync, createAssociatedTokenAccountInstruction } from '@solana/spl-token';
import { Program } from '@coral-xyz/anchor';
import { BN } from '@coral-xyz/anchor';
import type { PoolAccountData } from '@/types/pool';
import { getProgramAccounts } from '@/types/anchor-accounts';
import { 
  AdapterType,
  StepKind, 
  getAdapterAccounts, 
  getDefaultReserveAdapter,
  // DEFAULT_RESERVE_NOT_SET,
} from '@/lib/adapters';
import { needsRefreshForDefaultReserve, buildPoolRefreshTransaction } from '@/lib/refresh';
import { buildScopeRefreshPriceListInstructions, buildKaminoReserveRefreshInstructions } from '@/lib/adapters/kamino_refresh';

// Constants
const REFRESH_DISCRIMINATOR = Buffer.from([0xaa, 0x9b, 0x16, 0xfe, 0x93, 0xb5, 0x31, 0xa1]);
const DEPOSIT_DISCRIMINATOR = Buffer.from([242, 35, 198, 137, 82, 225, 242, 182]);
const VERSION_DISCRIMINATOR = Buffer.from([118, 65, 195, 198, 129, 216, 252, 192]);

/**
 * PDAs derivation functions
 * These are exported for reuse in the adapters library
 */
export function deriveKormConfigPDA(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('korm_config')],
    programId
  );
}

export function deriveKormAuthorityPDA(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('korm')],
    programId
  );
}

export function derivePoolLiquidityVaultPDA(programId: PublicKey, pool: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('pools_liquidity_vault'), pool.toBuffer()],
    programId
  );
}

export function deriveReserveLiquidityVaultPDA(
  programId: PublicKey,
  pool: PublicKey,
  baseMint: PublicKey,
  reserveIdx: number
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('reserves_liquidity_vault'),
      pool.toBuffer(),
      baseMint.toBuffer(),
      Buffer.from([reserveIdx]),
    ],
    programId
  );
}

export function deriveReserveAssetVaultPDA(
  programId: PublicKey,
  pool: PublicKey,
  assetMint: PublicKey,
  reserveIdx: number
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('asset_vault'),
      pool.toBuffer(),
      assetMint.toBuffer(),
      Buffer.from([reserveIdx]),
    ],
    programId
  );
}

// Derive LP mint PDA for a given user tier
// withdrawLockSec is always a BN (0 for PF/Senior, actual value for junior tiers)
function deriveUserTierLpMintPDA(programId: PublicKey, pool: PublicKey, userTier: number, withdrawLockSec: BN): [PublicKey, number] {
  const withdrawLockSecBuffer = Buffer.alloc(8);
  // Convert BN to BigInt for buffer
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
  const withdrawLockSecBigInt = BigInt(withdrawLockSec.toString());
  withdrawLockSecBuffer.writeBigUInt64LE(withdrawLockSecBigInt, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('user_tier_lp_mint'), pool.toBuffer(), Buffer.from([userTier]), withdrawLockSecBuffer],
    programId
  );
}

/**
 * Builds refresh instruction for a single adapter
 */
async function buildAdapterRefreshInstruction(
  connection: Connection,
  adapterProgramId: PublicKey,
  adapterCommonState: PublicKey,
  adapterSpecializedState: PublicKey
): Promise<TransactionInstruction> {
  // Fetch adapter common state to determine adapter type
  const adapterCommonAccount = await connection.getAccountInfo(adapterCommonState);
  if (!adapterCommonAccount) {
    throw new Error('Failed to fetch adapter_common_state account');
  }

  // Parse adapter type
  // Structure: discriminator (8 bytes) + version (1) + base_mint_decimals (1) + asset_a_mint_decimals (1) + asset_b_mint_decimals (1) + adapter_type (1)
  // So adapter_type is at offset 12
  if (adapterCommonAccount.data.length < 13) {
    throw new Error(`Adapter common state account data too small: ${adapterCommonAccount.data.length} bytes (expected at least 13)`);
  }
  const adapterType = adapterCommonAccount.data[12] as AdapterType;

  const accounts = [
    { pubkey: adapterCommonState, isSigner: false, isWritable: true },
    { pubkey: adapterSpecializedState, isSigner: false, isWritable: false },
  ];

  // Add adapter-specific remaining accounts
  if (adapterType === AdapterType.Kamino) {
    // Kamino adapter refresh needs: collateral_reserve, principal_reserve, obligation
    // Structure: discriminator (8) + version (1) + name (31) + collateral_reserve (32) + principal_reserve (32) + common_state (32) + obligation (32) + ...
    // collateral_reserve starts at offset 40 (8 + 1 + 31)
    // principal_reserve starts at offset 72 (8 + 1 + 31 + 32)
    // obligation starts at offset 136 (8 + 1 + 31 + 32 + 32 + 32)
    const kaminoStateAccount = await connection.getAccountInfo(adapterSpecializedState);
    if (!kaminoStateAccount) {
      throw new Error('Failed to fetch KaminoAdapterState account');
    }
    
    if (kaminoStateAccount.data.length < 168) {
      throw new Error(`Invalid KaminoAdapterState account: got ${kaminoStateAccount.data.length} bytes, expected at least 168 bytes`);
    }
    
    // Parse collateral_reserve (offset 40, 32 bytes)
    const collateralReserveBytes = kaminoStateAccount.data.slice(40, 72);
    const collateralReserve = new PublicKey(collateralReserveBytes);
    
    // Parse principal_reserve (offset 72, 32 bytes)
    const principalReserveBytes = kaminoStateAccount.data.slice(72, 104);
    const principalReserve = new PublicKey(principalReserveBytes);
    
    // Parse obligation (offset 136, 32 bytes)
    const obligationBytes = kaminoStateAccount.data.slice(136, 168);
    const obligation = new PublicKey(obligationBytes);
    
    // If obligation is default (all zeros), use system_program as placeholder
    const obligationAccount = obligation.equals(PublicKey.default) 
      ? SystemProgram.programId 
      : obligation;
    
    console.log('Kamino adapter refresh accounts:', {
      collateralReserve: collateralReserve.toString(),
      principalReserve: principalReserve.toString(),
      obligation: obligation.toString(),
      obligationAccount: obligationAccount.toString(),
    });
    
    // Add the 3 remaining accounts (all readonly)
    accounts.push({ pubkey: collateralReserve, isSigner: false, isWritable: false });
    accounts.push({ pubkey: principalReserve, isSigner: false, isWritable: false });
    accounts.push({ pubkey: obligationAccount, isSigner: false, isWritable: false });
  }

  return new TransactionInstruction({
    programId: adapterProgramId,
    keys: accounts,
    data: REFRESH_DISCRIMINATOR,
  });
}

/**
 * Builds adapter refresh instructions for all unique main adapter instances (idx 0) used in active reserves.
 * 
 * This matches the Rust implementation in utils/src/refresh.rs:
 * - Only collects main adapters (idx 0) from each active reserve, as only main adapters provide exchange rates
 * - Uniqueness is determined by all three fields: adapter, adapter_common_state, adapter_specialized_state
 * - For Kamino adapters, also builds Scope refresh (if enabled) and Kamino reserve refresh instructions
 */
async function buildAdapterRefreshInstructions(
  connection: Connection,
  pool: PoolAccountData
): Promise<TransactionInstruction[]> {
  const instructions: TransactionInstruction[] = [];
  const seenAdapters = new Set<string>();
  const defaultPubkey = PublicKey.default.toString();
  const KAMINO_ADAPTER_PROGRAM_ID = new PublicKey('kaMiSoQE6jc3evqya9bZrqyWr2boDmfox6bUye1eJ5K');

  // Collect unique adapter instances from active reserves
  // Only use main adapter (idx 0) for each reserve, as only main adapters provide exchange rates
  for (let reserveIdx = 0; reserveIdx < pool.reserves.length; reserveIdx++) {
    const reserve = pool.reserves[reserveIdx];
    if (reserve.active === 1) {
      // Only use main adapter (idx 0) - this is the adapter that provides exchange rates
      const adapterInstance = reserve.adapters[0];
      
      // Skip default/uninitialized adapters
      const adapterStr = adapterInstance.adapter.toString();
      if (adapterStr === defaultPubkey) {
        continue;
      }

      // Create unique key from all three fields
      const key = `${adapterStr}-${adapterInstance.adapterCommonState.toString()}-${adapterInstance.adapterSpecializedState.toString()}`;
      
      // Only add if we haven't seen this exact adapter instance before
      if (!seenAdapters.has(key)) {
        seenAdapters.add(key);
        
        console.log('Adding adapter refresh for:', adapterStr);
        
        // For Kamino adapters, we need to refresh in this exact order:
        // 1. Update ScopePrices for both collateral_reserve and principal_reserve (MANDATORY)
        // 2. Refresh Kamino collateral_reserve
        // 3. Refresh Kamino principal_reserve
        // 4. Refresh Kamino Adapter states (done below)
        // 5. Refresh Korm's Pool (done separately)
        if (adapterInstance.adapter.equals(KAMINO_ADAPTER_PROGRAM_ID)) {
          // 1. Build Scope RefreshPriceList instructions for both reserves (MANDATORY)
          // This MUST be the first instruction(s) (Scope program requirement)
          console.log('🔵 [buildAdapterRefreshInstructions] Kamino adapter detected - building Scope refresh instructions FIRST...');
          try {
            const scopeRefreshIxs = await buildScopeRefreshPriceListInstructions(
              connection,
              adapterInstance.adapterSpecializedState
            );
            console.log(`🔵 [buildAdapterRefreshInstructions] Scope refresh instructions result: ${scopeRefreshIxs.length} instructions`);
            if (scopeRefreshIxs.length > 0) {
              console.log('✅ [buildAdapterRefreshInstructions] Adding', scopeRefreshIxs.length, 'Scope RefreshPriceList instructions FIRST');
              instructions.push(...scopeRefreshIxs);
              console.log(`✅ [buildAdapterRefreshInstructions] Total instructions so far: ${instructions.length}`);
            } else {
              console.error('❌ [buildAdapterRefreshInstructions] No Scope RefreshPriceList instructions built!');
              console.error('❌ [buildAdapterRefreshInstructions] This will cause RefreshReserve to fail with "InvalidScopePriceAccount"!');
              console.error('❌ [buildAdapterRefreshInstructions] Check console logs from buildScopeRefreshPriceListInstructions for details');
            }
          } catch (error) {
            console.error('❌ [buildAdapterRefreshInstructions] Failed to build Scope RefreshPriceList instructions:', error);
            throw error; // Don't continue - this is critical!
          }
          
          // 2. Build Kamino reserve refresh instructions
          // These refresh both collateral_reserve and principal_reserve
          try {
            const reserveRefreshIxs = await buildKaminoReserveRefreshInstructions(
              connection,
              adapterInstance.adapterSpecializedState
            );
            console.log('Adding', reserveRefreshIxs.length, 'Kamino reserve refresh instructions');
            instructions.push(...reserveRefreshIxs);
          } catch (error) {
            console.error('Failed to build Kamino reserve refresh instructions:', error);
            throw error; // This is critical, so we should fail
          }
        }
        
        // 3. Then build the adapter refresh instruction
        const instruction = await buildAdapterRefreshInstruction(
          connection,
          adapterInstance.adapter,
          adapterInstance.adapterCommonState,
          adapterInstance.adapterSpecializedState
        );
        instructions.push(instruction);
      }
    }
  }

  return instructions;
}

/**
 * Builds pool refresh instruction
 */
function buildPoolRefreshInstruction(
  programId: PublicKey,
  poolKey: PublicKey,
  pool: PoolAccountData
): TransactionInstruction {
  const [kormConfigPDA] = deriveKormConfigPDA(programId);
  const [liquidityVaultPDA] = derivePoolLiquidityVaultPDA(programId, poolKey);
  const defaultPubkey = PublicKey.default.toString();

  const accounts = [
    { pubkey: poolKey, isSigner: false, isWritable: true },
    { pubkey: kormConfigPDA, isSigner: false, isWritable: false },
    { pubkey: liquidityVaultPDA, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];

  console.log('Building pool refresh with', pool.reserves.length, 'reserves');

  // Add remaining accounts for each active reserve (6 accounts per reserve)
  for (let reserveIdx = 0; reserveIdx < pool.reserves.length; reserveIdx++) {
    const reserve = pool.reserves[reserveIdx];
    if (reserve.active === 1) {
      console.log(`Reserve ${reserveIdx} is active, adding accounts...`);
      
      // Find first configured adapter
      const adapterInstance = reserve.adapters?.find(
        (adapter) => {
          const adapterPubkey = adapter.adapter || adapter.adapterProgramId;
          return adapterPubkey && adapterPubkey.toString() !== defaultPubkey;
        }
      );
      
      if (!adapterInstance) {
        throw new Error(`No configured adapter found in active reserve ${reserveIdx}`);
      }

      // 1. adapter_common_state
      accounts.push({ pubkey: adapterInstance.adapterCommonState, isSigner: false, isWritable: false });

      // 2. adapter_specialized_state
      accounts.push({ pubkey: adapterInstance.adapterSpecializedState, isSigner: false, isWritable: false });

      // 3. reserve_liquidity_vault
      const [reserveLiquidityVault] = deriveReserveLiquidityVaultPDA(programId, poolKey, pool.baseMint, reserveIdx);
      accounts.push({ pubkey: reserveLiquidityVault, isSigner: false, isWritable: false });

      // 4. asset_a_vault
      const [assetAVault] = deriveReserveAssetVaultPDA(programId, poolKey, reserve.assetAMint, reserveIdx);
      accounts.push({ pubkey: assetAVault, isSigner: false, isWritable: false });

      // 5. asset_b_vault
      const assetBMintStr = reserve.assetBMint.toString();
      const assetBMint = assetBMintStr === defaultPubkey ? reserve.assetAMint : reserve.assetBMint;
      const [assetBVault] = deriveReserveAssetVaultPDA(programId, poolKey, assetBMint, reserveIdx);
      accounts.push({ pubkey: assetBVault, isSigner: false, isWritable: false });

      // 6. position (readonly)
      // Use pool as placeholder when position is default
      // The program will skip validation for default position
      const positionStr = reserve.position?.toString();
      const position = positionStr === defaultPubkey || !reserve.position 
        ? poolKey 
        : reserve.position;
      accounts.push({ pubkey: position, isSigner: false, isWritable: false });
      
      console.log(`Reserve ${reserveIdx} accounts added (6 accounts)`);
    }
  }

  console.log(`Pool refresh instruction has ${accounts.length} accounts total`);

  return new TransactionInstruction({
    programId,
    keys: accounts,
    data: REFRESH_DISCRIMINATOR,
  });
}

/**
 * Builds deposit instruction
 * 
 * Account order (must match Rust build_deposit_instruction):
 * 0. pool (mut)
 * 1. liquidity_vault (mut)
 * 2. source_wallet (mut)
 * 3. destination_wallet (mut)
 * 4. reserve_asset_a_vault (mut) - Reserve asset A vault (or liquidity_vault as placeholder if no default_deposit_reserve)
 * 5. base_mint (readonly)
 * 6. lp_mint (mut)
 * 7. user_authority (signer)
 * 8. system_program (readonly)
 * 9. token_program (readonly)
 * 10. token_program_2022 (readonly)
 * 11. korm_authority (readonly)
 * 12..N. adapter_accounts (if default_deposit_reserve is set)
 */
function buildDepositInstruction(
  programId: PublicKey,
  poolKey: PublicKey,
  liquidityVault: PublicKey,
  sourceWallet: PublicKey,
  destinationWallet: PublicKey,
  reserveAssetAVault: PublicKey, // Reserve asset A vault (or liquidity_vault as placeholder)
  baseMint: PublicKey,
  lpMint: PublicKey,
  userAuthority: PublicKey,
  amount: BN,
  userTier: number,
  adapterAccounts: PublicKey[] = []
): TransactionInstruction {
  const [kormAuthority] = deriveKormAuthorityPDA(programId);

  // Build instruction data: discriminator + amount (u64) + user_tier (u8)
  const data = Buffer.alloc(8 + 8 + 1);
  DEPOSIT_DISCRIMINATOR.copy(data, 0);
  data.writeBigUInt64LE(BigInt(amount.toString()), 8);
  data.writeUInt8(userTier, 16);

  const accounts = [
    { pubkey: poolKey, isSigner: false, isWritable: true },
    { pubkey: liquidityVault, isSigner: false, isWritable: true },
    { pubkey: sourceWallet, isSigner: false, isWritable: true },
    { pubkey: destinationWallet, isSigner: false, isWritable: true },
    { pubkey: reserveAssetAVault, isSigner: false, isWritable: true }, // Reserve asset A vault (mut)
    { pubkey: baseMint, isSigner: false, isWritable: false },
    { pubkey: lpMint, isSigner: false, isWritable: true },
    { pubkey: userAuthority, isSigner: true, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: kormAuthority, isSigner: false, isWritable: false },
  ];

  // Add adapter accounts if provided
  // Structure: 0=adapter_common_state (mut), 1=specialized_state (mut), 2=source_wallet (mut), 3=destination_wallet (mut), 4=source_authority (signer), 5+=remaining
  if (adapterAccounts.length > 0) {
    // First 5 accounts have known mutability (same for all adapters)
    if (adapterAccounts.length >= 1) {
      accounts.push({ pubkey: adapterAccounts[0], isSigner: false, isWritable: true }); // adapter_common_state (mut)
    }
    if (adapterAccounts.length >= 2) {
      accounts.push({ pubkey: adapterAccounts[1], isSigner: false, isWritable: true }); // adapter_specialized_state (mut)
    }
    if (adapterAccounts.length >= 3) {
      accounts.push({ pubkey: adapterAccounts[2], isSigner: false, isWritable: true }); // source_wallet (mut)
    }
    if (adapterAccounts.length >= 4) {
      accounts.push({ pubkey: adapterAccounts[3], isSigner: false, isWritable: true }); // destination_wallet (mut)
    }
    if (adapterAccounts.length >= 5) {
      accounts.push({ pubkey: adapterAccounts[4], isSigner: false, isWritable: false }); // source_authority (signer, but not writable)
    }
    // Remaining accounts (5+) - mutability depends on adapter type
    // For Dummy adapter deposit: base_mint (readonly), token_program (readonly), token_program_2022 (readonly),
    //                             liquidity_vault (mut), lp_mint (mut), dummy_authority (readonly), instruction_sysvar (readonly), adapter_program_id (readonly)
    // For Kamino adapter deposit: accounts come from kaminoRemainingAccounts with correct mutability flags
    // We need to get the mutability from the AccountMeta returned by remainingAccounts
    // But getAdapterAccounts returns PublicKey[], so we need to reconstruct mutability
    // For now, we'll use the same logic as Dummy adapter for indices, but this should be improved
    // TODO: Refactor to preserve mutability flags from AccountMeta
    for (let i = 5; i < adapterAccounts.length; i++) {
      const account = adapterAccounts[i];
      // For Dummy adapter, indices 8 and 9 (liquidity_vault and lp_mint) are writable
      // For Kamino adapter, indices 0 (kamino_reserve), 4 (reserve_liquidity_supply), 5 (reserve_collateral_mint) are writable
      // Since adapterAccounts starts at index 5, we need to map:
      // - Kamino index 0 (kamino_reserve) -> adapterAccounts index 5 -> isWritable = true
      // - Kamino index 4 (reserve_liquidity_supply) -> adapterAccounts index 9 -> isWritable = true
      // - Kamino index 5 (reserve_collateral_mint) -> adapterAccounts index 10 -> isWritable = true
      // Map to Kamino remaining accounts index (kaminoIndex not used, but kept for documentation)
      const isWritable = (i === 5 || i === 9 || i === 10) || (i === 8 || i === 9); // Kamino writable OR Dummy writable
      accounts.push({ pubkey: account, isSigner: false, isWritable });
    }
  }

  return new TransactionInstruction({
    programId,
    keys: accounts,
    data,
  });
}

/**
 * Builds refresh transaction (adapters + pool)
 */
export async function buildRefreshTransaction(
  connection: Connection,
  program: Program,
  poolKey: PublicKey,
  userAuthority: PublicKey
): Promise<Transaction> {
  const programId = program.programId;

  console.log('Loading pool account for refresh...');
  const accounts = getProgramAccounts(program);
  const poolAccount = await accounts.pool.fetch(poolKey);

  // Build transaction
  const transaction = new Transaction();

  // Step 1: Add adapter refresh instructions
  console.log('Building adapter refresh instructions...');
  const adapterRefreshInstructions = await buildAdapterRefreshInstructions(connection, poolAccount);
  console.log(`Found ${adapterRefreshInstructions.length} adapter(s) to refresh`);
  adapterRefreshInstructions.forEach(ix => transaction.add(ix));

  // Step 2: Add pool refresh instruction
  console.log('Building pool refresh instruction...');
  const poolRefreshInstruction = buildPoolRefreshInstruction(programId, poolKey, poolAccount);
  transaction.add(poolRefreshInstruction);

  // Set transaction properties
  transaction.feePayer = userAuthority;
  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;

  console.log('Refresh transaction built:', {
    instructions: transaction.instructions.length,
    blockhash: blockhash.slice(0, 8) + '...',
  });

  return transaction;
}

/**
 * Builds version instruction (used to increase compute budget)
 */
export function buildVersionInstruction(programId: PublicKey, noError: boolean): TransactionInstruction {
  // Build instruction data: discriminator (8 bytes) + no_error (1 byte as u8: 0 or 1)
  const data = Buffer.alloc(9);
  VERSION_DISCRIMINATOR.copy(data, 0);
  data.writeUInt8(noError ? 1 : 0, 8);

  return new TransactionInstruction({
    programId,
    keys: [], // Version instruction takes no accounts
    data,
  });
}

/**
 * Builds deposit-only transaction (without refresh)
 */
async function buildDepositOnlyTransaction(
  connection: Connection,
  program: Program,
  poolKey: PublicKey,
  userAuthority: PublicKey,
  amount: string,
  userTier: number
): Promise<Transaction> {
  const programId = program.programId;

  console.log('Loading pool account for deposit...');
  const accounts = getProgramAccounts(program);
  const poolAccount = await accounts.pool.fetch(poolKey);
  
  const baseMint = poolAccount.baseMint;
  const decimals = poolAccount.baseMintDecimals;

  console.log('Pool info:', {
    baseMint: baseMint.toString(),
    decimals,
  });

  // Convert amount to lamports
  const amountLamports = new BN(parseFloat(amount) * Math.pow(10, decimals));
  console.log('Deposit amount:', {
    human: amount,
    lamports: amountLamports.toString(),
  });

  // Get withdraw_lock_sec for the tier
  let withdrawLockSec: BN;
  if (userTier === 255) { // USER_TIER_POINT_FARMER
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
    withdrawLockSec = new BN(0);
  } else if (userTier === 254) { // USER_TIER_SENIOR
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
    withdrawLockSec = new BN(0);
  } else {
    // Junior tier - get from pool
    if (userTier >= poolAccount.juniorTiers.length) {
      throw new Error(`Invalid junior tier index: ${userTier}`);
    }
    const juniorTier = poolAccount.juniorTiers[userTier];
    if (!juniorTier || juniorTier.name[0] === 0) {
      throw new Error(`Junior tier ${userTier} is not initialized`);
    }
    // Convert withdrawLockSec to BN
    const lockSec = juniorTier.withdrawLockSec;
    if (lockSec === undefined || lockSec === null) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(0);
       
    } else if (typeof lockSec === 'string') {
      withdrawLockSec = new BN(lockSec);
       
    } else if (typeof lockSec === 'number') {
      withdrawLockSec = new BN(lockSec);
    } else if (lockSec instanceof BN) {
      withdrawLockSec = lockSec;
    } else {
      // Handle case where it has toString() method
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(lockSec.toString());
    }
  }

  // Derive PDAs
  const [liquidityVault] = derivePoolLiquidityVaultPDA(programId, poolKey);
  const [lpMint] = deriveUserTierLpMintPDA(programId, poolKey, userTier, withdrawLockSec);

  console.log('Derived accounts:', {
    liquidityVault: liquidityVault.toString(),
    lpMint: lpMint.toString(),
  });

  // Get user's ATAs
  const sourceWallet = getAssociatedTokenAddressSync(baseMint, userAuthority, false, TOKEN_PROGRAM_ID);
  const destinationWallet = getAssociatedTokenAddressSync(lpMint, userAuthority, false, TOKEN_PROGRAM_ID);

  console.log('User token accounts:', {
    source: sourceWallet.toString(),
    destination: destinationWallet.toString(),
  });

  // Check source account exists and has balance
  const sourceAccountInfo = await connection.getAccountInfo(sourceWallet);
  if (!sourceAccountInfo) {
    throw new Error(`Source token account does not exist. Please ensure you have ${baseMint.toString()} tokens in your wallet.`);
  }

  // Build transaction
  const transaction = new Transaction();

  // Step 1: Ensure destination ATA exists (create if needed)
  const destinationAccountInfo = await connection.getAccountInfo(destinationWallet);
  if (!destinationAccountInfo) {
    console.log('Will create destination ATA in deposit transaction...');
    const createATAInstruction = createAssociatedTokenAccountInstruction(
      userAuthority,
      destinationWallet,
      userAuthority,
      lpMint,
      TOKEN_PROGRAM_ID
    );
    transaction.add(createATAInstruction);
  } else {
    console.log('Destination ATA already exists');
  }

  // Step 2: Derive reserve_asset_a_vault and collect adapter accounts
  // If default_deposit_reserve is set, derive the actual vault; otherwise use liquidity_vault as placeholder
  let reserveAssetAVault = liquidityVault; // Default placeholder
  const adapterAccounts: PublicKey[] = [];
  
  // Get and validate default reserve adapter if set
  const defaultAdapter = await getDefaultReserveAdapter(
    connection,
    poolAccount,
    poolAccount.defaultDepositReserve,
    'deposit'
  );

  if (defaultAdapter) {
    const { adapterInstance, adapterType } = defaultAdapter;
    const reserveIdx = poolAccount.defaultDepositReserve;
    const reserve = poolAccount.reserves[reserveIdx];

    // Derive reserve_asset_a_vault
    const [reserveAssetAVaultPDA] = deriveReserveAssetVaultPDA(
      programId,
      poolKey,
      reserve.assetAMint,
      reserveIdx
    );
    reserveAssetAVault = reserveAssetAVaultPDA;
    console.log('Using reserve asset A vault:', reserveAssetAVault.toString());

    // Get korm_authority for adapter CPI call
    const [kormAuthorityPDA] = deriveKormAuthorityPDA(programId);

    // Derive reserve_asset_b_vault for the reserve
    const assetBMintStr = reserve.assetBMint.toString();
    const assetBMint = assetBMintStr === PublicKey.default.toString() ? reserve.assetAMint : reserve.assetBMint;
    const [reserveAssetBVault] = deriveReserveAssetVaultPDA(
      programId,
      poolKey,
      assetBMint,
      reserveIdx
    );

    // Get adapter accounts using the library function
    const adapterAccountsPubkeys = await getAdapterAccounts({
      connection,
      adapterType,
      stepKind: StepKind.DEPOSIT,
      adapterCommonState: new PublicKey(adapterInstance.adapterCommonState),
      adapterSpecializedState: new PublicKey(adapterInstance.adapterSpecializedState),
      adapterProgramId: new PublicKey(adapterInstance.adapter),
      sourceWallet: sourceWallet, // user's source wallet
      destinationWallet: reserveAssetAVault, // reserve_asset_a_vault (where LP tokens go)
      kormAuthority: kormAuthorityPDA,
      reserveAssetBVault: reserveAssetBVault,
    });

    adapterAccounts.push(...adapterAccountsPubkeys);
    console.log(`Collected ${adapterAccounts.length} adapter accounts for deposit`);
  }

  // Step 3: Add version instruction to increase compute budget
  const versionInstruction = buildVersionInstruction(programId, true);
  transaction.add(versionInstruction);

  // Step 4: Add deposit instruction
  console.log('Building deposit instruction...');
  const depositInstruction = buildDepositInstruction(
    programId,
    poolKey,
    liquidityVault,
    sourceWallet,
    destinationWallet,
    reserveAssetAVault, // Reserve asset A vault (or liquidity_vault as placeholder)
    baseMint,
    lpMint,
    userAuthority,
    amountLamports,
    userTier,
    adapterAccounts // adapter_accounts - now properly collected
  );
  transaction.add(depositInstruction);

  // Set transaction properties
  transaction.feePayer = userAuthority;
  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;

  console.log('Deposit transaction built:', {
    instructions: transaction.instructions.length,
    blockhash: blockhash.slice(0, 8) + '...',
  });

  return transaction;
}

/**
 * Builds deposit transactions based on pool configuration
 * 
 * If default_deposit_reserve is set and uses Kamino adapter:
 *   Returns array: [refreshTx, depositTx] (2 transactions)
 * Otherwise:
 *   Returns array: [depositTx] (1 transaction, no refresh needed)
 */
export async function buildDepositTransactions(
  connection: Connection,
  program: Program,
  poolKey: PublicKey,
  userAuthority: PublicKey,
  amount: string,
  userTier: number
): Promise<Transaction[]> {
  console.log('=== Building deposit transactions ===');
  
  // Load pool to check default_deposit_reserve
  const accounts = getProgramAccounts(program);
  const poolAccount = await accounts.pool.fetch(poolKey);
  
  // Try both camelCase and snake_case field names (Anchor might use either)
  const defaultDepositReserve = poolAccount.defaultDepositReserve ?? poolAccount.default_deposit_reserve;
  
  console.log('Pool account fields:', {
    defaultDepositReserve: poolAccount.defaultDepositReserve,
    default_deposit_reserve: poolAccount.default_deposit_reserve,
    resolved: defaultDepositReserve,
    poolKeys: Object.keys(poolAccount).filter(k => k.includes('default') || k.includes('reserve')),
  });
  console.log('Pool default_deposit_reserve:', defaultDepositReserve);
  
  // Check if refresh is needed
  let needsRefresh = false;
  try {
    console.log('[buildDepositTransactions] Checking if refresh is needed...');
    needsRefresh = await needsRefreshForDefaultReserve(
      connection,
      poolAccount,
      defaultDepositReserve,
      'deposit'
    );
    console.log('[buildDepositTransactions] needsRefresh result:', needsRefresh);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[buildDepositTransactions] Error checking refresh:', error);
    // If error is about unsupported adapter, throw it
    if (errorMessage.includes('Unsupported on-chain configuration')) {
      throw error;
    }
    // Otherwise, rethrow
    throw error;
  }
  
  // Build deposit transaction
  const depositTx = await buildDepositOnlyTransaction(
    connection,
    program,
    poolKey,
    userAuthority,
    amount,
    userTier
  );
  
  if (needsRefresh) {
    // Transaction 1: Refresh (for Kamino adapter)
    console.log('Default deposit reserve uses Kamino adapter, refresh required');
    const refreshTx = await buildPoolRefreshTransaction(
      connection,
      program,
      poolKey,
      userAuthority
    );
    
    console.log('=== Split transactions ready ===');
    console.log('TX1 (Refresh):', refreshTx.instructions.length, 'instructions');
    console.log('TX2 (Deposit):', depositTx.instructions.length, 'instructions');
    
    return [refreshTx, depositTx];
  } else {
    // No refresh needed (default_deposit_reserve not set or not Kamino)
    console.log('=== Single transaction ready ===');
    console.log('TX1 (Deposit):', depositTx.instructions.length, 'instructions');
    
    return [depositTx];
  }
}

