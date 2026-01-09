import { 
  Connection, 
  PublicKey, 
  TransactionInstruction, 
  Transaction,
} from '@solana/web3.js';
import { Program } from '@coral-xyz/anchor';
import { BN } from '@coral-xyz/anchor';
import type { PoolAccountData } from '@/types/pool';
import { getProgramAccounts, type WithdrawRequestAccount } from '@/types/anchor-accounts';

// Constants
const DELETE_WITHDRAW_REQUEST_DISCRIMINATOR = Buffer.from([87, 74, 173, 249, 174, 202, 143, 107]);

// User tier constants
const USER_TIER_POINT_FARMER = 255;
const USER_TIER_SENIOR = 254;

/**
 * Builds delete withdraw request instruction
 */
function buildDeleteWithdrawRequestInstruction(
  programId: PublicKey,
  withdrawQueue: PublicKey,
  withdrawRequest: PublicKey,
  userAuthority: PublicKey
): TransactionInstruction {
  // Build instruction data: just the discriminator (no parameters)
  const data = Buffer.from(DELETE_WITHDRAW_REQUEST_DISCRIMINATOR);

  const accounts = [
    { pubkey: withdrawQueue, isSigner: false, isWritable: true },
    { pubkey: withdrawRequest, isSigner: false, isWritable: true },
    { pubkey: userAuthority, isSigner: true, isWritable: false },
  ];

  console.log('Delete withdraw request instruction accounts:', accounts.length);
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
 * Builds cancel (delete) withdraw request transaction
 * This sets the status to CANCELLED and removes it from the queue
 * Can only be done for NEW requests
 */
export async function buildCancelTransaction(
  connection: Connection,
  program: Program,
  withdrawRequestPubkey: PublicKey,
  userAuthority: PublicKey
): Promise<Transaction> {
  console.log('=== Building cancel transaction ===');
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

  // Find the pool for this withdraw request
  const poolInfo = await findPoolForWithdrawRequest(
    program,
    withdrawRequestPubkey,
    withdrawRequest.id
  );

  if (!poolInfo) {
    throw new Error('Could not find pool for withdraw request');
  }

  const { poolAccount } = poolInfo;
  console.log('Pool found');

  // Get withdraw queue from pool based on user tier
  let withdrawQueue: PublicKey;
  if (withdrawRequest.userTier === USER_TIER_POINT_FARMER) {
    withdrawQueue = poolAccount.pointFarmersQueue;
  } else if (withdrawRequest.userTier === USER_TIER_SENIOR) {
    withdrawQueue = poolAccount.seniorQueue;
  } else {
    // Junior tier - get queue from junior tier
    const tierIndex = withdrawRequest.userTier;
    if (tierIndex >= poolAccount.juniorTiers.length) {
      throw new Error(`Invalid junior tier index: ${tierIndex}`);
    }
    const juniorTier = poolAccount.juniorTiers[tierIndex];
    if (!juniorTier || juniorTier.name[0] === 0) {
      throw new Error(`Junior tier ${tierIndex} is not initialized`);
    }
    withdrawQueue = juniorTier.withdrawQueue;
  }
  console.log('Withdraw queue:', withdrawQueue.toString());

  // Build the delete instruction
  const deleteInstruction = buildDeleteWithdrawRequestInstruction(
    programId,
    withdrawQueue,
    withdrawRequestPubkey,
    userAuthority
  );

  const transaction = new Transaction();
  transaction.add(deleteInstruction);

  // Set transaction properties
  transaction.feePayer = userAuthority;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;

  console.log('Cancel transaction built:', {
    instructions: transaction.instructions.length,
    blockhash,
    lastValidBlockHeight,
  });

  // Calculate transaction size
  const serializedSize = transaction.serializeMessage().length;
  console.log('Transaction size:', serializedSize, 'bytes');

  return transaction;
}

