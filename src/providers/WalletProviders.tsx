import { useMemo } from 'react'

import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react'
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
  TrustWalletAdapter,
} from '@solana/wallet-adapter-wallets'

interface WalletProvidersProps {
  children: React.ReactNode
}

export const WalletProviders = ({ children }: WalletProvidersProps) => {
  const endpoint = import.meta.env.VITE_SOLANA_RPC_ENDPOINT || 'https://solana-rpc.publicnode.com'

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter(), new TrustWalletAdapter()],
    [],
  )

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  )
}
