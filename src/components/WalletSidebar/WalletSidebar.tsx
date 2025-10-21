import { FC, useMemo, useState } from 'react'

import { WalletName, WalletReadyState } from '@solana/wallet-adapter-base'
import { useWallet } from '@solana/wallet-adapter-react'

import { useUsdcBalance } from '@/hooks'

import { Sheet, SheetContent, SheetHeader } from '../ui/sheet'
import {
  BalanceDisplay,
  CloseButton,
  ConnectedHeader,
  FooterContent,
  SubTabs,
  TokenBalance,
  TokenBalanceItem,
  WalletListItem,
} from './components'
import { useWalletSidebar } from './hooks'

export const WalletSidebar: FC = () => {
  const { isOpen, close } = useWalletSidebar()
  const { wallets, select, connect, publicKey, disconnect } = useWallet()
  const [subTab, setSubTab] = useState<'balances' | 'positions' | 'activity'>('balances')

  const { data: usdcBalance = 0, isLoading: isLoadingBalance } = useUsdcBalance()

  const tokenBalances: TokenBalance[] = useMemo(() => {
    if (!publicKey || isLoadingBalance) return []

    return [
      {
        symbol: 'USDC',
        name: 'USD Coin',
        mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        balance: usdcBalance,
        decimals: 6,
        usdValue: usdcBalance, // USDC is 1:1 with USD
        icon: '', // We'll render USDCIcon component instead
      },
    ]
  }, [publicKey, usdcBalance, isLoadingBalance])

  const installedWallets = useMemo(
    () => wallets.filter((w) => w.readyState === WalletReadyState.Installed),
    [wallets],
  )

  const otherWallets = useMemo(
    () => wallets.filter((w) => w.readyState !== WalletReadyState.Installed),
    [wallets],
  )

  const handleSelect = async (name: WalletName<string>) => {
    try {
      select(name)
      await connect()
      close()
    } catch (err) {
      console.error('Wallet connect error', err)
    }
  }

  const handleDisconnect = async () => {
    try {
      await disconnect()
      close()
    } catch (err) {
      console.error('Wallet disconnect error', err)
    }
  }

  // Connected wallet view
  if (publicKey) {
    return (
      <Sheet open={isOpen} onOpenChange={close}>
        <SheetContent
          side="right"
          className="flex w-[400px] max-w-[90vw] flex-col border-0 bg-blue-950 p-0"
        >
          <SheetHeader className="space-y-4 px-6 py-4">
            <ConnectedHeader address={publicKey.toString()} onDisconnect={handleDisconnect} />
          </SheetHeader>

          <div className="px-6">
            <BalanceDisplay totalBalance={isLoadingBalance ? 0 : usdcBalance} />
          </div>

          <div className="px-6">
            <SubTabs activeTab={subTab} onTabChange={setSubTab} />
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {subTab === 'balances' && (
              <div className="space-y-3">
                {tokenBalances.length > 0 ? (
                  tokenBalances.map((token) => <TokenBalanceItem key={token.mint} token={token} />)
                ) : (
                  <div className="py-8 text-center text-white/50">No tokens found</div>
                )}
              </div>
            )}
            {subTab === 'positions' && (
              <div className="py-8 text-center text-white/50">No positions found</div>
            )}
            {subTab === 'activity' && (
              <div className="py-8 text-center text-white/50">No recent activity</div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  // Connect wallet view
  return (
    <Sheet open={isOpen} onOpenChange={close}>
      <SheetContent
        side="right"
        className="flex w-[400px] max-w-[90vw] flex-col border-0 bg-blue-950 p-0"
      >
        <SheetHeader className="space-y-0 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="text-xl font-bold text-white">Connect your Solana Wallet</div>
            <CloseButton onClose={close} />
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {installedWallets.length > 0 && (
            <div className="space-y-3">
              <div className="px-1 text-sm text-white/70">Detected</div>
              <div className="space-y-2">
                {installedWallets.map((w) => (
                  <WalletListItem
                    key={w.adapter.name}
                    walletName={w.adapter.name}
                    icon={w.adapter.icon}
                    isInstalled={w.readyState === WalletReadyState.Installed}
                    onSelect={handleSelect}
                  />
                ))}
              </div>
            </div>
          )}

          {otherWallets.length > 0 && (
            <div className="space-y-3">
              <div className="px-1 text-sm font-semibold text-white/70">Other Wallets</div>
              <div className="space-y-2">
                {otherWallets.map((w) => (
                  <WalletListItem
                    key={w.adapter.name}
                    walletName={w.adapter.name}
                    icon={w.adapter.icon}
                    isInstalled={w.readyState === WalletReadyState.Installed}
                    onSelect={handleSelect}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <FooterContent />
      </SheetContent>
    </Sheet>
  )
}
