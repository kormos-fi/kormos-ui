import { FC } from 'react'

import { WalletName } from '@solana/wallet-adapter-base'
import { Copy, LogOut, User, X } from 'lucide-react'

import { Button } from '@/components/Buttons/Button'
import { toast } from '@/components/Toast'

import { USDCIcon } from '@/assets/USDC'
import { cn, shortenAddress } from '@/utils/common'
import { formatTrailingZeros } from '@/utils/formatInputs'

interface WalletListItemProps {
  walletName: WalletName<string>
  icon: string
  isInstalled: boolean
  onSelect: (name: WalletName<string>) => void
}

export const WalletListItem: FC<WalletListItemProps> = ({
  walletName,
  icon,
  isInstalled,
  onSelect,
}) => {
  return (
    <Button
      variant="secondary"
      onClick={() => onSelect(walletName)}
      className="flex h-14 w-full items-center justify-start gap-2 rounded-xl px-4"
    >
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10">
        <img src={icon} alt={walletName} className="h-6 w-6 object-contain" />
      </div>
      <div className="flex flex-1 items-center justify-between">
        <span className="font-medium">{walletName}</span>
        <span className="text-xs text-white/70">{isInstalled ? 'Detected' : 'Install'}</span>
      </div>
    </Button>
  )
}

export const FooterContent = () => {
  return (
    <div className="flex items-center justify-center py-6">
      <p className="text-xs text-blue-500">By connecting your wallet, you agree to Kormos.</p>
    </div>
  )
}

export const CloseButton = ({ onClose }: { onClose: () => void }) => {
  return (
    <Button variant="secondary" size="sm" onClick={() => onClose()} className="size-8 p-0">
      <X className="h-5 w-5" />
    </Button>
  )
}

// Connected Wallet Components
interface ConnectedHeaderProps {
  address: string
  onDisconnect: () => void
}

export const ConnectedHeader: FC<ConnectedHeaderProps> = ({ address, onDisconnect }) => {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      toast.success('Address copied to clipboard')
    } catch {
      toast.error('Failed to copy address')
    }
  }

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600">
          <User className="h-5 w-5 text-white" />
        </div>
        <span className="font-medium text-white">{shortenAddress(address)}</span>
        <button
          onClick={handleCopy}
          className="cursor-pointer text-white/70 transition-colors hover:text-white"
          title="Copy address"
        >
          <Copy className="h-4 w-4" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        {/* <button className="cursor-pointer text-white/70 transition-colors hover:text-white">
          <Settings className="h-5 w-5" />
        </button> */}
        <button
          onClick={onDisconnect}
          className="cursor-pointer text-white/70 transition-colors hover:text-white"
          title="Disconnect wallet"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}

interface BalanceDisplayProps {
  totalBalance: number
}

export const BalanceDisplay: FC<BalanceDisplayProps> = ({ totalBalance }) => {
  return (
    <div className="rounded-xl bg-gradient-to-br from-blue-900/50 to-blue-800/30 p-6 backdrop-blur-sm">
      <div className="mb-2 text-sm font-medium text-white/60">Total Balance</div>
      <div className="flex items-baseline gap-2">
        <div className="text-2xl font-bold text-white">${totalBalance.toFixed(2)}</div>
        <div className="text-lg font-medium text-white/80">USD</div>
      </div>
    </div>
  )
}

export type SubTab = 'balances' | 'positions' | 'activity'

interface SubTabsProps {
  activeTab: SubTab
  onTabChange: (tab: SubTab) => void
}

export const SubTabs: FC<SubTabsProps> = ({ activeTab, onTabChange }) => {
  return (
    <div className="flex gap-4 border-b border-blue-700">
      <button
        onClick={() => onTabChange('balances')}
        className={cn(
          'relative cursor-pointer pb-3 text-sm font-medium transition-colors',
          activeTab === 'balances'
            ? 'cursor-default text-white after:absolute after:right-0 after:bottom-0 after:left-0 after:h-0.5 after:bg-blue-500'
            : 'text-white/70 hover:text-white',
        )}
      >
        Balances
      </button>
      <button
        onClick={() => onTabChange('positions')}
        className={cn(
          'pointer-events-none relative cursor-pointer pb-3 text-sm font-medium opacity-50 transition-colors',
          activeTab === 'positions'
            ? 'text-white after:absolute after:right-0 after:bottom-0 after:left-0 after:h-0.5 after:bg-blue-500'
            : 'text-white/70 hover:text-white',
        )}
      >
        Positions
      </button>
      <button
        onClick={() => onTabChange('activity')}
        className={cn(
          'pointer-events-none relative cursor-pointer pb-3 text-sm font-medium opacity-50 transition-colors',
          activeTab === 'activity'
            ? 'text-white after:absolute after:right-0 after:bottom-0 after:left-0 after:h-0.5 after:bg-blue-500'
            : 'text-white/70 hover:text-white',
        )}
      >
        Activity
      </button>
    </div>
  )
}

export interface TokenBalance {
  symbol: string
  name: string
  mint: string
  balance: number
  decimals: number
  usdValue: number
  icon: string
}

interface TokenBalanceItemProps {
  token: TokenBalance
}

export const TokenBalanceItem: FC<TokenBalanceItemProps> = ({ token }) => {
  const displayBalance = token.balance < 0.01 ? token.balance.toFixed(8) : token.balance.toFixed(2)

  return (
    <div className="group flex items-center gap-3 rounded-xl bg-blue-900/30 px-4 py-4 transition-all hover:bg-blue-800/40 hover:shadow-lg">
      <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500/20 to-blue-600/20 ring-2 ring-blue-500/30 transition-all group-hover:ring-blue-400/50">
        {token.symbol === 'USDC' ? (
          <USDCIcon className="h-7 w-7" />
        ) : token.icon ? (
          <img src={token.icon} alt={token.symbol} className="h-7 w-7 object-contain" />
        ) : (
          <span className="text-sm font-bold text-white">{token.symbol.slice(0, 2)}</span>
        )}
      </div>
      <div className="flex-1">
        <div className="text-base font-semibold text-white">{token.symbol}</div>
        <div className="text-sm text-white/60">{token.name}</div>
      </div>
      <div className="text-right">
        <div className="text-base font-semibold text-white">
          {formatTrailingZeros(displayBalance)}
        </div>
        <div className="text-sm font-medium text-blue-400">
          ${formatTrailingZeros(token.usdValue.toFixed(2))}
        </div>
      </div>
    </div>
  )
}
