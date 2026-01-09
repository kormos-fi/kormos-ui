import { AnchorProvider, Program, type Idl, Wallet } from '@coral-xyz/anchor';
import { Connection, PublicKey, Keypair, Transaction, VersionedTransaction } from '@solana/web3.js';
import type { AnchorWallet } from '@solana/wallet-adapter-react';

export const KORM_PROGRAM_ID = new PublicKey('Kormk2ApdocHHWLG6JLCp4RHpYCjCJWyv2Xc3mHFkbh');

// IDL will be loaded dynamically
let cachedIdl: Idl | null = null;

async function loadIdl(): Promise<Idl> {
  if (cachedIdl) {
    console.log('anchor.ts: Using cached IDL');
    return cachedIdl;
  }
  
  try {
    // Add cache busting timestamp
    const timestamp = Date.now();
    console.log('anchor.ts: Fetching IDL from /korm.json');
    const response = await fetch(`/korm.json?t=${timestamp}`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    cachedIdl = await response.json();
    if (!cachedIdl) {
      throw new Error('Failed to parse IDL from response');
    }
    console.log('anchor.ts: IDL loaded successfully');
    console.log('anchor.ts: IDL address:', cachedIdl.address);
    console.log('anchor.ts: First account name:', cachedIdl.accounts?.[0]?.name);
    return cachedIdl;
  } catch (error) {
    console.error('anchor.ts: Failed to load IDL:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error('Failed to load Korm IDL: ' + errorMessage);
  }
}

// Dummy wallet for read-only access
class ReadOnlyWallet implements Wallet {
  constructor(readonly payer: Keypair) {}

  async signTransaction<T extends Transaction | VersionedTransaction>(_tx: T): Promise<T> {
    throw new Error('Read-only wallet cannot sign transactions');
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(_txs: T[]): Promise<T[]> {
    throw new Error('Read-only wallet cannot sign transactions');
  }

  get publicKey(): PublicKey {
    return this.payer.publicKey;
  }
}

export function getProvider(connection: Connection, wallet: AnchorWallet): AnchorProvider {
  return new AnchorProvider(connection, wallet, {
    commitment: 'confirmed',
  });
}

export async function getKormProgram(provider: AnchorProvider) {
  const idl = await loadIdl();
  return new Program(idl, provider);
}

export async function getKormProgramReadonly(connection: Connection) {
  const idl = await loadIdl();
  // Create a dummy wallet for read-only access
  const dummyWallet = new ReadOnlyWallet(Keypair.generate());
  const provider = new AnchorProvider(connection, dummyWallet, {
    commitment: 'confirmed',
  });
  return new Program(idl, provider);
}

