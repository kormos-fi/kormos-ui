import { FC } from 'react'

import { useWallet } from '@solana/wallet-adapter-react'

import { LockedWithdrawModal, WithdrawModal } from '@/components/Modals'
import { PageWrapper } from '@/components/PageWrapper'

import { KUSD_TOKEN } from '@/constants/tokens'
import { useMockTransaction } from '@/hooks'
import { useModal } from '@/stores'

import {
  ActivePositionRow,
  ConnectWalletPrompt,
  PortfolioTable,
  StatsCards,
  WithdrawalPositionRow,
} from './components'
import {
  type ActivePosition,
  MOCK_ACTIVE_POSITIONS,
  MOCK_WITHDRAWAL_POSITIONS,
  TOTAL_DEPOSITED,
  TOTAL_EARNED,
  type WithdrawalPosition,
} from './constants'

export const PortfolioPage = () => {
  const { publicKey } = useWallet()
  const { open, close } = useModal()
  const { executeMockTransaction } = useMockTransaction()

  const handleWithdrawConfirm = async () => {
    const signature = await executeMockTransaction()
    if (!signature) return
    close()
  }

  const handleWithdraw = (id: string): void => {
    const position = MOCK_ACTIVE_POSITIONS.find((p) => p.id === id)
    if (!position) return

    // Check if position is liquid or locked
    if (position.timeLock === 'liquid') {
      // Show regular withdraw modal for liquid positions
      open(WithdrawModal as unknown as FC<Record<string, unknown>>, {
        availableAmount: position.amount,
        selectedToken: KUSD_TOKEN,
        onWithdraw: () => handleWithdrawConfirm(),
      })
    } else {
      // Show locked withdraw modal for locked positions
      open(LockedWithdrawModal as unknown as FC<Record<string, unknown>>, {
        lockAmount: position.amount,
        duration: position.timeLock,
        timeRemaining: position.timeRemaining || 0,
        selectedToken: KUSD_TOKEN,
        onStartWithdraw: () => handleWithdrawConfirm(),
      })
    }
  }

  return (
    <PageWrapper
      title={publicKey ? 'Check your funds' : undefined}
      subtitle={publicKey ? 'Edit the parameters to adjust the risks' : undefined}
      maxWidth="2xl"
    >
      {!publicKey ? (
        <ConnectWalletPrompt />
      ) : (
        <>
          <StatsCards totalDeposited={TOTAL_DEPOSITED} totalEarned={TOTAL_EARNED} />

          <PortfolioTable
            title="Active positions"
            columns={[
              { key: 'amount', label: 'Amount' },
              { key: 'earned', label: 'Earned' },
              { key: 'timeLock', label: 'Time-Lock' },
              { key: 'apy', label: 'APY' },
              { key: 'actions', label: '' },
            ]}
            data={MOCK_ACTIVE_POSITIONS}
            gridCols="grid-cols-5"
            renderRow={(position: ActivePosition) => (
              <ActivePositionRow
                amount={position.amount}
                earned={position.earned}
                timeLock={position.timeLock}
                apyRate={position.apyRate}
                onWithdraw={() => handleWithdraw(position.id)}
              />
            )}
          />

          <div className="mb-12">
            <PortfolioTable
              title="Active Withdrawals"
              columns={[
                { key: 'amount', label: 'Amount' },
                { key: 'earned', label: 'Earned' },
                { key: 'timeLeft', label: 'Time Left' },
                { key: 'apy', label: 'APY' },
              ]}
              data={MOCK_WITHDRAWAL_POSITIONS}
              gridCols="grid-cols-4"
              renderRow={(position: WithdrawalPosition) => (
                <WithdrawalPositionRow
                  amount={position.amount}
                  earned={position.earned}
                  timeLeft={position.timeLeft}
                  apyRate={position.apyRate}
                />
              )}
            />
          </div>
        </>
      )}
    </PageWrapper>
  )
}
