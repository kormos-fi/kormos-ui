import { FC } from 'react'

import { useWallet } from '@solana/wallet-adapter-react'

import { Button } from '@/components/Buttons/Button'

import { shortenAddress } from '@/utils/common'

import { WalletSidebar } from '../WalletSidebar'
import { useWalletSidebar } from '../WalletSidebar/hooks'

interface ConnectWalletButtonProps {
  className?: string
}

export const ConnectWalletButton: FC<ConnectWalletButtonProps> = ({ className }) => {
  const { publicKey } = useWallet()
  const { open } = useWalletSidebar()

  return (
    <>
      {!publicKey && (
        <Button onClick={open} className={className}>
          Connect wallet
        </Button>
      )}

      {publicKey && (
        <Button onClick={open} className={className} variant="tertiary">
          {shortenAddress(publicKey.toBase58())}
        </Button>
      )}

      <WalletSidebar />
    </>
  )
}
