import { useMemo } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { Layout } from '@/components/layout/layout';
import { HomePage } from '@/pages/home-page';
import { AboutPage } from '@/pages/about-page';
import { Notifications } from '@/components/notifications/notifications';
import { getRpcEndpoint, getNetwork } from '@/config/rpc';
import '@solana/wallet-adapter-react-ui/styles.css';
import './App.scss';

function App() {
  const endpoint = useMemo(() => getRpcEndpoint(), []);
  // Network is configured but not directly used in WalletProvider in current setup
  useMemo(() => getNetwork(), []);

  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
    ],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
              </Routes>
            </Layout>
            <Notifications />
          </BrowserRouter>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export default App;
