import { 
  Connection, 
  PublicKey, 
  TransactionInstruction, 
  Transaction,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync, createAssociatedTokenAccountInstruction } from '@solana/spl-token';
import { Program } from '@coral-xyz/anchor';
import { BN } from '@coral-xyz/anchor';
import { HoldingData } from '@/types';
import { getProgramAccounts } from '@/types/anchor-accounts';
import { 
  StepKind,
  getAdapterAccounts, 
  getDefaultReserveAdapter,
} from '@/lib/adapters';
import { needsRefreshForDefaultReserve, buildPoolRefreshTransaction } from '@/lib/refresh';

// Constants - Must match the CLI discriminators from utils/src/korm_ix_builders.rs
const INSTANT_WITHDRAW_DISCRIMINATOR = Buffer.from([171, 49, 145, 176, 48, 101, 112, 162]);
const REQUEST_WITHDRAW_DISCRIMINATOR = Buffer.from([137, 95, 187, 96, 250, 138, 31, 182]);

/**
 * PDAs derivation functions (reusing from deposit.ts)
 */
import { 
  deriveKormAuthorityPDA,
  derivePoolLiquidityVaultPDA,
  deriveReserveAssetVaultPDA,
  deriveReserveLiquidityVaultPDA,
  buildVersionInstruction,
} from './deposit';

function deriveWithdrawRequestPDA(programId: PublicKey, pool: PublicKey, withdrawRequestId: BN): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('withdraw_request'),
      pool.toBuffer(),
      withdrawRequestId.toArrayLike(Buffer, 'le', 8),
    ],
    programId
  );
}

function deriveWithdrawLpEscrowPDA(programId: PublicKey, pool: PublicKey, withdrawRequestId: BN): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('withdraw_lp_escrow'),
      pool.toBuffer(),
      withdrawRequestId.toArrayLike(Buffer, 'le', 8),
    ],
    programId
  );
}

/**
 * Builds instant withdraw instruction (for Point Farmers and Senior tiers)
 */
function buildInstantWithdrawInstruction(
  programId: PublicKey,
  poolKey: PublicKey,
  liquidityVault: PublicKey,
  sourceWallet: PublicKey,
  destinationWallet: PublicKey,
  lpMint: PublicKey,
  userAuthority: PublicKey,
  lpAmount: BN,
  adapterAccounts: PublicKey[] = []
): TransactionInstruction {
  const [kormAuthority] = deriveKormAuthorityPDA(programId);

  // Build instruction data: discriminator + lp_token_amount (u64)
  const data = Buffer.alloc(8 + 8);
  INSTANT_WITHDRAW_DISCRIMINATOR.copy(data, 0);
  data.writeBigUInt64LE(BigInt(lpAmount.toString()), 8);

  const accounts = [
    { pubkey: poolKey, isSigner: false, isWritable: true },
    { pubkey: liquidityVault, isSigner: false, isWritable: true },
    { pubkey: sourceWallet, isSigner: false, isWritable: true },
    { pubkey: destinationWallet, isSigner: false, isWritable: true },
    { pubkey: lpMint, isSigner: false, isWritable: true },
    { pubkey: userAuthority, isSigner: true, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: kormAuthority, isSigner: false, isWritable: false },
  ];

  // Add adapter accounts if provided (for default_withdraw_reserve)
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
    // For Dummy adapter withdraw: base_mint (readonly), liquidity_vault (mut), lp_mint (mut), 
    //                             dummy_authority (readonly), token_program (readonly), token_program_2022 (readonly), 
    //                             instruction_sysvar (readonly), adapter_program_id (readonly)
    // For Kamino adapter withdraw: kamino_reserve (mut), kamino_lending_market (readonly), 
    //                              kamino_lending_market_authority (readonly), reserve_liquidity_mint (readonly),
    //                              reserve_liquidity_supply (mut), reserve_collateral_mint (mut),
    //                              token_program (readonly), token_program_2022 (readonly),
    //                              instruction_sysvar (readonly), kamino_lending_program (readonly)
    // So in adapterAccounts array starting from index 5:
    // Dummy: 5=base_mint (readonly), 6=liquidity_vault (mut), 7=lp_mint (mut), 8+=others (readonly)
    // Kamino: 5=kamino_reserve (mut), 6=kamino_lending_market (readonly), 7=kamino_lending_market_authority (readonly),
    //         8=reserve_liquidity_mint (readonly), 9=reserve_liquidity_supply (mut), 10=reserve_collateral_mint (mut),
    //         11+=others (readonly)
    for (let i = 5; i < adapterAccounts.length; i++) {
      const account = adapterAccounts[i];
      // For Dummy adapter, indices 6 and 7 (liquidity_vault and lp_mint) are writable
      // For Kamino adapter, indices 5 (kamino_reserve), 9 (reserve_liquidity_supply), 10 (reserve_collateral_mint) are writable
      const isWritable = (i === 6 || i === 7) || (i === 5 || i === 9 || i === 10);
      accounts.push({ pubkey: account, isSigner: false, isWritable });
    }
  }

  console.log('Instant withdraw instruction accounts:', accounts.length);
  accounts.forEach((acc, idx) => {
    console.log(`  [${idx}] ${acc.pubkey.toString()} - signer:${acc.isSigner}, writable:${acc.isWritable}`);
  });

  return new TransactionInstruction({
    programId,
    keys: accounts,
    data,
  });
}

/**
 * Builds request withdraw instruction (for Junior tiers with lock period)
 */
function buildRequestWithdrawInstruction(
  programId: PublicKey,
  poolKey: PublicKey,
  withdrawQueue: PublicKey,
  sourceWallet: PublicKey,
  targetWallet: PublicKey,
  lpMint: PublicKey,
  withdrawRequest: PublicKey,
  lpEscrow: PublicKey,
  userAuthority: PublicKey,
  lpAmount: BN,
  allowAutoClaim: number
): TransactionInstruction {
  const [kormAuthority] = deriveKormAuthorityPDA(programId);

  // Build instruction data: discriminator + lp_tokens_amount (u64) + allow_auto_claim (u8)
  const data = Buffer.alloc(8 + 8 + 1);
  REQUEST_WITHDRAW_DISCRIMINATOR.copy(data, 0);
  data.writeBigUInt64LE(BigInt(lpAmount.toString()), 8);
  data.writeUInt8(allowAutoClaim, 16);

  const accounts = [
    { pubkey: poolKey, isSigner: false, isWritable: true },
    { pubkey: withdrawQueue, isSigner: false, isWritable: true },
    { pubkey: sourceWallet, isSigner: false, isWritable: true },
    { pubkey: targetWallet, isSigner: false, isWritable: false },
    { pubkey: lpMint, isSigner: false, isWritable: false },
    { pubkey: withdrawRequest, isSigner: false, isWritable: true },
    { pubkey: lpEscrow, isSigner: false, isWritable: true },
    { pubkey: userAuthority, isSigner: true, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    { pubkey: kormAuthority, isSigner: false, isWritable: false },
  ];

  return new TransactionInstruction({
    programId,
    keys: accounts,
    data,
  });
}

/**
 * Determines if a tier supports instant withdraw
 */
function isInstantWithdrawTier(tierName: string): boolean {
  return tierName === 'Point Farmers' || tierName === 'Senior';
}

/**
 * Builds withdraw transaction for instant withdrawal (Point Farmers & Senior)
 * Includes refresh + instant withdraw
 */
async function buildInstantWithdrawTransaction(
  connection: Connection,
  program: Program,
  holding: HoldingData,
  userAuthority: PublicKey,
  amount: string
): Promise<Transaction> {
  const programId = program.programId;
  const poolKey = holding.poolAddress;

  console.log('Building instant withdraw transaction...');
  console.log('Pool:', poolKey.toString());
  console.log('Tier:', holding.tier);
  console.log('Amount:', amount, 'LP tokens');

  // Load pool
  const accounts = getProgramAccounts(program);
  const poolAccount = await accounts.pool.fetch(poolKey);
  const decimals = poolAccount.baseMintDecimals;
  const baseMint = poolAccount.baseMint;

  // Convert amount to lamports
  const amountLamports = new BN(parseFloat(amount) * Math.pow(10, decimals));

  // Derive accounts
  const [liquidityVault] = derivePoolLiquidityVaultPDA(programId, poolKey);
  const destinationWallet = getAssociatedTokenAddressSync(baseMint, userAuthority, false, TOKEN_PROGRAM_ID);

  console.log('=== Instant Withdraw Transaction Details ===');
  console.log('Program ID:', programId.toString());
  console.log('Pool:', poolKey.toString());
  console.log('Base mint:', baseMint.toString());
  console.log('LP mint:', holding.lpMint.toString());
  console.log('Liquidity vault:', liquidityVault.toString());
  console.log('Source wallet (LP tokens):', holding.userWallet.toString());
  console.log('Destination wallet (base tokens):', destinationWallet.toString());
  console.log('User authority:', userAuthority.toString());
  console.log('Amount (lamports):', amountLamports.toString());
  
  // Verify the source wallet actually holds LP tokens
  console.log('\n=== Verifying Source Wallet ===');
  try {
    const sourceAccountInfo = await connection.getAccountInfo(holding.userWallet);
    if (sourceAccountInfo) {
      console.log('✅ Source wallet exists');
      console.log('Owner:', sourceAccountInfo.owner.toString());
    } else {
      console.error('❌ Source wallet does not exist!');
    }
  } catch (err) {
    console.error('Error checking source wallet:', err);
  }

  // Check if destination ATA exists
  const destAccountInfo = await connection.getAccountInfo(destinationWallet);

  // Collect adapter accounts if default_withdraw_reserve is set
  const adapterAccounts: PublicKey[] = [];
  
  // Get and validate default reserve adapter if set
  const defaultAdapter = await getDefaultReserveAdapter(
    connection,
    poolAccount,
    poolAccount.defaultWithdrawReserve,
    'instant_withdraw'
  );

  if (defaultAdapter) {
    const { adapterInstance, adapterType } = defaultAdapter;
    const reserveIdx = poolAccount.defaultWithdrawReserve;
    const reserve = poolAccount.reserves[reserveIdx];

    // Get korm_authority for adapter CPI call
    const [kormAuthorityPDA] = deriveKormAuthorityPDA(programId);

    // Derive reserve vaults
    const [reserveAssetAVault] = deriveReserveAssetVaultPDA(
      programId,
      poolKey,
      reserve.assetAMint,
      reserveIdx
    );
    const [reserveLiquidityVault] = deriveReserveLiquidityVaultPDA(
      programId,
      poolKey,
      baseMint,
      reserveIdx
    );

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
    // For instant_withdraw: source_wallet = reserve_asset_a_vault (LP tokens), destination_wallet = reserve_liquidity_vault (base tokens)
    const adapterAccountsPubkeys = await getAdapterAccounts({
      connection,
      adapterType,
      stepKind: StepKind.WITHDRAW,
      adapterCommonState: new PublicKey(adapterInstance.adapterCommonState),
      adapterSpecializedState: new PublicKey(adapterInstance.adapterSpecializedState),
      adapterProgramId: new PublicKey(adapterInstance.adapter),
      sourceWallet: reserveAssetAVault, // reserve_asset_a_vault (where LP tokens are)
      destinationWallet: reserveLiquidityVault, // reserve_liquidity_vault (where base tokens go)
      kormAuthority: kormAuthorityPDA,
      reserveAssetBVault: reserveAssetBVault,
    });

    adapterAccounts.push(...adapterAccountsPubkeys);
    console.log(`Collected ${adapterAccounts.length} adapter accounts for instant_withdraw`);
  }

  // Build transaction
  const transaction = new Transaction();

  // Add version instruction to increase compute budget
  const versionInstruction = buildVersionInstruction(programId, true);
  transaction.add(versionInstruction);

  // Create destination ATA if needed
  if (!destAccountInfo) {
    console.log('Creating destination ATA for base tokens...');
    const createATAInstruction = createAssociatedTokenAccountInstruction(
      userAuthority,
      destinationWallet,
      userAuthority,
      baseMint,
      TOKEN_PROGRAM_ID
    );
    transaction.add(createATAInstruction);
  }

  // Add instant withdraw instruction
  const withdrawInstruction = buildInstantWithdrawInstruction(
    programId,
    poolKey,
    liquidityVault,
    holding.userWallet,
    destinationWallet,
    holding.lpMint,
    userAuthority,
    amountLamports,
    adapterAccounts
  );
  transaction.add(withdrawInstruction);

  // Set transaction properties
  transaction.feePayer = userAuthority;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;

  console.log('Instant withdraw transaction built:', {
    instructions: transaction.instructions.length,
    blockhash,
    lastValidBlockHeight,
  });

  // Calculate transaction size
  const serializedSize = transaction.serializeMessage().length;
  console.log('Transaction size:', serializedSize, 'bytes');

  return transaction;
}

/**
 * Builds request withdraw transaction (for Junior tiers)
 * Creates a withdraw request that must mature before claiming
 */
async function buildRequestWithdrawTransaction(
  connection: Connection,
  program: Program,
  holding: HoldingData,
  userAuthority: PublicKey,
  amount: string
): Promise<Transaction> {
  const programId = program.programId;
  const poolKey = holding.poolAddress;

  console.log('Building request withdraw transaction...');
  console.log('Pool:', poolKey.toString());
  console.log('Tier:', holding.tier);
  console.log('Amount:', amount, 'LP tokens');

  // Load pool
  const accounts = getProgramAccounts(program);
  const poolAccount = await accounts.pool.fetch(poolKey);
  const decimals = poolAccount.baseMintDecimals;
  const baseMint = poolAccount.baseMint;

  // Find the tier index
  let userTier = 0;
  for (let i = 0; i < poolAccount.juniorTiers.length; i++) {
    const junior = poolAccount.juniorTiers[i];
    if (junior.name[0] !== 0) {
      const tierNameBytes = new Uint8Array(junior.name);
      const decoder = new TextDecoder();
      const tierName = decoder.decode(tierNameBytes).replace(/\0/g, '').trim();
      if (tierName === holding.tier) {
        userTier = i;
        break;
      }
    }
  }

  console.log('Junior tier index:', userTier);

  // Get withdraw queue from junior tier
  if (userTier >= poolAccount.juniorTiers.length) {
    throw new Error(`Invalid junior tier index: ${userTier}`);
  }
  const juniorTier = poolAccount.juniorTiers[userTier];
  if (!juniorTier || juniorTier.name[0] === 0) {
    throw new Error(`Junior tier ${userTier} is not initialized`);
  }
  const withdrawQueue = juniorTier.withdrawQueue;
  console.log('Withdraw queue:', withdrawQueue.toString());

  // Get next withdraw request ID from pool
  const nextWithdrawId = poolAccount.nextWithdrawId;
  console.log('Next withdraw ID:', nextWithdrawId.toString());

  // Derive withdraw request and escrow PDAs
  const [withdrawRequest] = deriveWithdrawRequestPDA(programId, poolKey, nextWithdrawId);
  const [lpEscrow] = deriveWithdrawLpEscrowPDA(programId, poolKey, nextWithdrawId);

  console.log('Withdraw request PDA:', withdrawRequest.toString());
  console.log('LP escrow PDA:', lpEscrow.toString());

  // Target wallet for receiving base tokens (user's ATA for base mint)
  const targetWallet = getAssociatedTokenAddressSync(baseMint, userAuthority, false, TOKEN_PROGRAM_ID);

  // Convert amount to lamports
  const amountLamports = new BN(parseFloat(amount) * Math.pow(10, decimals));

  // Check if target ATA exists
  const targetAccountInfo = await connection.getAccountInfo(targetWallet);

  // Build transaction
  const transaction = new Transaction();

  // Create target ATA if needed
  if (!targetAccountInfo) {
    console.log('Creating target ATA for base tokens...');
    const createATAInstruction = createAssociatedTokenAccountInstruction(
      userAuthority,
      targetWallet,
      userAuthority,
      baseMint,
      TOKEN_PROGRAM_ID
    );
    transaction.add(createATAInstruction);
  }

  // Add request withdraw instruction
  const withdrawInstruction = buildRequestWithdrawInstruction(
    programId,
    poolKey,
    withdrawQueue,
    holding.userWallet,
    targetWallet,
    holding.lpMint,
    withdrawRequest,
    lpEscrow,
    userAuthority,
    amountLamports,
    1 // allow_auto_claim = 1 (yes)
  );
  transaction.add(withdrawInstruction);

  // Set transaction properties
  transaction.feePayer = userAuthority;
  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;

  console.log('Request withdraw transaction built:', {
    instructions: transaction.instructions.length,
  });

  return transaction;
}

/**
 * Main function to build withdraw transactions
 * Returns [refreshTx, withdrawTx] for instant withdrawals with Kamino adapter
 * Returns [withdrawTx] for instant withdrawals without refresh or junior tier request withdrawals
 */
export async function buildWithdrawTransactions(
  connection: Connection,
  program: Program,
  holding: HoldingData,
  userAuthority: PublicKey,
  amount: string
): Promise<Transaction[]> {
  console.log('=== Building withdraw transactions ===');
  console.log('Holding tier:', holding.tier);
  console.log('Amount:', amount);

  const isInstant = isInstantWithdrawTier(holding.tier);
  console.log('Withdraw type:', isInstant ? 'Instant' : 'Request');

  if (isInstant) {
    // Point Farmers & Senior: May need refresh + instant withdraw
    console.log('Building instant withdraw transaction...');
    
    // Load pool to check default_withdraw_reserve
    const accounts = getProgramAccounts(program);
    const poolAccount = await accounts.pool.fetch(holding.poolAddress);
    const defaultWithdrawReserve = poolAccount.defaultWithdrawReserve;
    
    console.log('Pool default_withdraw_reserve:', defaultWithdrawReserve);
    
    // Check if refresh is needed
    let needsRefresh = false;
    try {
      needsRefresh = await needsRefreshForDefaultReserve(
        connection,
        poolAccount,
        defaultWithdrawReserve,
        'instant_withdraw'
      );
    } catch (error: unknown) {
      // If error is about unsupported adapter, throw it
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes('Unsupported on-chain configuration')) {
        throw error;
      }
      // Otherwise, rethrow
      throw error;
    }
    
    const withdrawTx = await buildInstantWithdrawTransaction(
      connection,
      program,
      holding,
      userAuthority,
      amount
    );
    
    if (needsRefresh) {
      // Transaction 1: Refresh (for Kamino adapter)
      console.log('Default withdraw reserve uses Kamino adapter, refresh required');
      const refreshTx = await buildPoolRefreshTransaction(
        connection,
        program,
        holding.poolAddress,
        userAuthority
      );
      
      console.log('Both transactions ready');
      console.log('TX1 (Refresh):', refreshTx.instructions.length, 'instructions');
      console.log('TX2 (Withdraw):', withdrawTx.instructions.length, 'instructions');
      return [refreshTx, withdrawTx];
    } else {
      // No refresh needed
      console.log('No refresh needed (default_withdraw_reserve not set or not using Kamino adapter)');
      console.log('TX1 (Withdraw):', withdrawTx.instructions.length, 'instructions');
      return [withdrawTx];
    }
  } else {
    // Junior tiers: Only request withdraw (no refresh needed)
    console.log('Building request withdraw transaction...');
    const withdrawTx = await buildRequestWithdrawTransaction(
      connection,
      program,
      holding,
      userAuthority,
      amount
    );

    console.log('Transaction ready');
    return [withdrawTx];
  }
}

