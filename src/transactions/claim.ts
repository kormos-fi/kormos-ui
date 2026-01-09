import { 
  Connection, 
  PublicKey, 
  TransactionInstruction, 
  Transaction,
  SystemProgram,
} from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';
import { Program } from '@coral-xyz/anchor';
import { BN } from '@coral-xyz/anchor';
import type { PoolAccountData } from '@/types/pool';
import { getProgramAccounts, type WithdrawRequestAccount } from '@/types/anchor-accounts';
import { 
  deriveKormAuthorityPDA,
  derivePoolLiquidityVaultPDA,
  deriveReserveAssetVaultPDA,
  deriveReserveLiquidityVaultPDA,
} from './deposit';
import { 
  StepKind, 
  getAdapterAccounts, 
  getDefaultReserveAdapter,
} from '@/lib/adapters';
import { needsRefreshForDefaultReserve, buildPoolRefreshTransaction } from '@/lib/refresh';

// Constants
const CLAIM_LIQUIDITY_DISCRIMINATOR = Buffer.from([251, 128, 63, 153, 183, 229, 5, 185]);
const VERSION_DISCRIMINATOR = Buffer.from([118, 65, 195, 198, 129, 216, 252, 192]);

// User tier constants
const USER_TIER_POINT_FARMER = 255;
const USER_TIER_SENIOR = 254;

/**
 * Builds version instruction (used to increase compute budget)
 */
function buildVersionInstruction(programId: PublicKey, noError: boolean): TransactionInstruction {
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

// Derive LP mint PDA for a given user tier
// withdrawLockSec is always a BN (0 for PF/Senior, actual value for junior tiers)
function deriveUserTierLpMintPDA(programId: PublicKey, pool: PublicKey, userTier: number, withdrawLockSec: BN): [PublicKey, number] {
  const withdrawLockSecBuffer = Buffer.alloc(8);
  // Convert BN to BigInt for buffer
  const withdrawLockSecBigInt = BigInt(withdrawLockSec.toString());
  withdrawLockSecBuffer.writeBigUInt64LE(withdrawLockSecBigInt, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from('user_tier_lp_mint'), pool.toBuffer(), Buffer.from([userTier]), withdrawLockSecBuffer],
    programId
  );
}

/**
 * Builds claim liquidity instruction
 */
function buildClaimLiquidityInstruction(
  programId: PublicKey,
  poolKey: PublicKey,
  withdrawQueue: PublicKey,
  withdrawRequest: PublicKey,
  lpEscrow: PublicKey,
  liquidityVault: PublicKey,
  destinationWallet: PublicKey,
  lpMint: PublicKey,
  userAuthority: PublicKey,
  adapterAccounts: PublicKey[] = []
): TransactionInstruction {
  const [kormAuthority] = deriveKormAuthorityPDA(programId);

  // Build instruction data: just the discriminator (no parameters)
  const data = Buffer.from(CLAIM_LIQUIDITY_DISCRIMINATOR);

  const accounts = [
    { pubkey: poolKey, isSigner: false, isWritable: true },
    { pubkey: withdrawQueue, isSigner: false, isWritable: true },
    { pubkey: withdrawRequest, isSigner: false, isWritable: true },
    { pubkey: lpEscrow, isSigner: false, isWritable: true },
    { pubkey: lpMint, isSigner: false, isWritable: true },
    { pubkey: liquidityVault, isSigner: false, isWritable: true },
    { pubkey: destinationWallet, isSigner: false, isWritable: true },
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

  console.log('Claim liquidity instruction accounts:', accounts.length);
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
 * Finds which pool a withdraw request belongs to
 */
async function findPoolForWithdrawRequest(
  program: Program,
  withdrawRequestPubkey: PublicKey,
  withdrawRequestId: BN
): Promise<{ poolKey: PublicKey; poolAccount: PoolAccountData } | null> {
  console.log('Finding pool for withdraw request...');
  console.log('Withdraw request:', withdrawRequestPubkey.toString());
  console.log('Withdraw request ID:', withdrawRequestId.toString());

  // Load all pools
  const accounts = getProgramAccounts(program);
  const poolAccounts = await accounts.pool.all();
  console.log('Loaded', poolAccounts.length, 'pools');

  // Try each pool to see which one produces a matching PDA
  for (const poolAcc of poolAccounts) {
    const poolKey = poolAcc.publicKey;
    
    // Derive the expected PDA for this pool + request ID
    const [expectedPDA] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('withdraw_request'),
        poolKey.toBuffer(),
        withdrawRequestId.toArrayLike(Buffer, 'le', 8),
      ],
      program.programId
    );
    
    // Check if it matches
    if (expectedPDA.equals(withdrawRequestPubkey)) {
      console.log('✅ Found matching pool:', poolKey.toString());
      return {
        poolKey,
        poolAccount: poolAcc.account,
      };
    }
  }

  console.error('❌ No pool found for withdraw request');
  return null;
}

/**
 * Builds claim liquidity transactions
 * Returns [refreshTx, claimTx] if refresh is needed (Kamino adapter)
 * Returns [claimTx] if no refresh needed
 */
export async function buildClaimTransactions(
  connection: Connection,
  program: Program,
  withdrawRequestPubkey: PublicKey,
  userAuthority: PublicKey
): Promise<Transaction[]> {
  console.log('=== Building claim transactions ===');
  console.log('Withdraw request:', withdrawRequestPubkey.toString());
  console.log('User authority:', userAuthority.toString());

  const programId = program.programId;

  // Load the withdraw request account
  console.log('Loading withdraw request account...');
  const accounts = getProgramAccounts(program);
  const withdrawRequest: WithdrawRequestAccount = await accounts.withdrawRequest.fetch(withdrawRequestPubkey);
  console.log('Withdraw request loaded:');
  console.log('  ID:', withdrawRequest.id.toString());
  console.log('  User tier:', withdrawRequest.userTier);
  console.log('  Status:', withdrawRequest.status);
  console.log('  Owner:', withdrawRequest.owner.toString());
  console.log('  Target wallet:', withdrawRequest.targetWallet.toString());
  console.log('  Amount requested:', withdrawRequest.amountRequested.toString());
  console.log('  Amount fulfilled:', withdrawRequest.amountFulfilled.toString());

  // Find the pool for this withdraw request
  const poolInfo = await findPoolForWithdrawRequest(
    program,
    withdrawRequestPubkey,
    withdrawRequest.id
  );

  if (!poolInfo) {
    throw new Error('Could not find pool for withdraw request');
  }

  const { poolKey, poolAccount } = poolInfo;
  console.log('Pool found:', poolKey.toString());
  
  // Check if refresh is needed based on default_withdraw_reserve
  const defaultWithdrawReserve = poolAccount.defaultWithdrawReserve;
  console.log('Pool default_withdraw_reserve:', defaultWithdrawReserve);
  
  let needsRefresh = false;
  try {
    needsRefresh = await needsRefreshForDefaultReserve(
      connection,
      poolAccount,
      defaultWithdrawReserve ?? 0,
      'claim_liquidity'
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

  // Get withdraw queue from pool based on user tier
  let withdrawQueue: PublicKey;
  let withdrawLockSec: BN;
  if (withdrawRequest.userTier === USER_TIER_POINT_FARMER) {
    withdrawQueue = poolAccount.pointFarmersQueue;
    withdrawLockSec = new BN(0);
  } else if (withdrawRequest.userTier === USER_TIER_SENIOR) {
    withdrawQueue = poolAccount.seniorQueue;
    withdrawLockSec = new BN(0);
  } else {
    // Junior tier - get queue and withdraw_lock_sec from pool
    const tierIndex = withdrawRequest.userTier;
    if (tierIndex >= poolAccount.juniorTiers.length) {
      throw new Error(`Invalid junior tier index: ${tierIndex}`);
    }
    const juniorTier = poolAccount.juniorTiers[tierIndex];
    if (!juniorTier || juniorTier.name[0] === 0) {
      throw new Error(`Junior tier ${tierIndex} is not initialized`);
    }
    withdrawQueue = juniorTier.withdrawQueue;
    // Convert withdrawLockSec to BN - handle all possible types
    const lockSec = juniorTier.withdrawLockSec;
    if (lockSec === undefined || lockSec === null) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(0);
    } else if (typeof lockSec === 'string') {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(lockSec);
    } else if (typeof lockSec === 'number') {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(lockSec);
    } else if (lockSec instanceof BN) {
      withdrawLockSec = lockSec;
    } else {
      // Handle case where it has toString() method (from Anchor deserialization)
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      withdrawLockSec = new BN(lockSec.toString());
    }
  }
  console.log('Withdraw queue:', withdrawQueue.toString());
  console.log('Withdraw lock sec:', withdrawLockSec.toString());

  // Derive necessary PDAs
  const [lpMint] = deriveUserTierLpMintPDA(programId, poolKey, withdrawRequest.userTier, withdrawLockSec);
  const [lpEscrow] = deriveWithdrawLpEscrowPDA(programId, poolKey, withdrawRequest.id);
  const [liquidityVault] = derivePoolLiquidityVaultPDA(programId, poolKey);

  console.log('LP mint:', lpMint.toString());
  console.log('LP escrow:', lpEscrow.toString());
  console.log('Liquidity vault:', liquidityVault.toString());
  console.log('Destination wallet:', withdrawRequest.targetWallet.toString());

  // Collect adapter accounts if default_withdraw_reserve is set
  const adapterAccounts: PublicKey[] = [];
  
  // Get and validate default reserve adapter if set
  const defaultAdapter = await getDefaultReserveAdapter(
    connection,
    poolAccount,
    poolAccount.defaultWithdrawReserve,
    'claim_liquidity'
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
      poolAccount.baseMint,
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
    // For claim_liquidity: source_wallet = reserve_asset_a_vault (LP tokens), destination_wallet = reserve_liquidity_vault (base tokens)
    const adapterAccountsPubkeys = await getAdapterAccounts({
      connection,
      adapterType,
      stepKind: StepKind.WITHDRAW, // claim_liquidity uses WITHDRAW step kind
      adapterCommonState: new PublicKey(adapterInstance.adapterCommonState),
      adapterSpecializedState: new PublicKey(adapterInstance.adapterSpecializedState),
      adapterProgramId: new PublicKey(adapterInstance.adapter),
      sourceWallet: reserveAssetAVault, // reserve_asset_a_vault (where LP tokens are)
      destinationWallet: reserveLiquidityVault, // reserve_liquidity_vault (where base tokens go)
      kormAuthority: kormAuthorityPDA,
      reserveAssetBVault: reserveAssetBVault,
    });

    adapterAccounts.push(...adapterAccountsPubkeys);
    console.log(`Collected ${adapterAccounts.length} adapter accounts for claim_liquidity`);
  }

  // Build Transaction 2: Claim
  console.log('\n=== Building claim transaction ===');
  const claimInstruction = buildClaimLiquidityInstruction(
    programId,
    poolKey,
    withdrawQueue,
    withdrawRequestPubkey,
    lpEscrow,
    liquidityVault,
    withdrawRequest.targetWallet,
    lpMint,
    userAuthority,
    adapterAccounts
  );

  const claimTx = new Transaction();
  // Add version instruction to increase compute budget
  const versionInstruction = buildVersionInstruction(programId, true);
  claimTx.add(versionInstruction);
  claimTx.add(claimInstruction);

  // Set transaction properties
  claimTx.feePayer = userAuthority;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  claimTx.recentBlockhash = blockhash;

  console.log('Claim transaction built:', {
    instructions: claimTx.instructions.length,
    blockhash,
    lastValidBlockHeight,
  });

  // Calculate transaction size
  const serializedSize = claimTx.serializeMessage().length;
  console.log('Transaction size:', serializedSize, 'bytes');

  if (needsRefresh) {
    // Transaction 1: Refresh (for Kamino adapter)
    console.log('\n=== Building refresh transaction ===');
    const refreshTx = await buildPoolRefreshTransaction(
      connection,
      program,
      poolKey,
      userAuthority
    );
    
    console.log('TX1 (Refresh):', refreshTx.instructions.length, 'instructions');
    console.log('TX2 (Claim):', claimTx.instructions.length, 'instructions');
    console.log('\n✅ Both transactions ready');
    return [refreshTx, claimTx];
  } else {
    // No refresh needed
    console.log('No refresh needed (default_withdraw_reserve not set or not using Kamino adapter)');
    console.log('TX1 (Claim):', claimTx.instructions.length, 'instructions');
    console.log('\n✅ Transaction ready');
    return [claimTx];
  }
}

