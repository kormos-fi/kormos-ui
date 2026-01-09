import { useState, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { getProvider, getKormProgram } from '@/utils/anchor';
import { buildWithdrawTransactions } from '@/transactions/withdraw';
import { rootStore } from '@/stores';
import { HoldingData } from '@/types';

export interface UseWithdrawParams {
  holding: HoldingData;
  amount: string;
}

export interface UseWithdrawReturn {
  withdraw: (params: UseWithdrawParams) => Promise<void>;
  loading: boolean;
  error: Error | null;
}

export function useWithdraw(): UseWithdrawReturn {
  const { connection } = useConnection();
  const { publicKey, signTransaction, sendTransaction: sendTx } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const withdraw = useCallback(
    async ({ holding, amount }: UseWithdrawParams) => {
      if (!publicKey || !signTransaction) {
        rootStore.notificationsStore.error('Ошибка', 'Кошелек не подключен');
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const wallet = { publicKey, signTransaction } as import('@solana/wallet-adapter-react').AnchorWallet;
        const provider = getProvider(connection, wallet);
        const program = await getKormProgram(provider);

        rootStore.notificationsStore.info('Подготовка транзакции', 'Строим транзакцию вывода...');

        const transactions = await buildWithdrawTransactions(
          connection,
          program,
          holding,
          publicKey,
          amount
        );

        console.log(`Built ${transactions.length} transaction(s)`);

        let lastSignature: string | null = null;

        for (let i = 0; i < transactions.length; i++) {
          const tx = transactions[i];
          const isLast = i === transactions.length - 1;

          if (transactions.length > 1 && i === 0) {
            rootStore.notificationsStore.info('Обновление данных', 'Отправка транзакции обновления...');
          }

          const signature = await sendTx(tx, connection, {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
          });

          lastSignature = signature;
          console.log(`✅ TX${i + 1} sent! Signature: ${signature}`);

          if (!isLast) {
            rootStore.notificationsStore.info('Ожидание подтверждения', `Ожидание подтверждения транзакции ${i + 1}...`);

            const confirmation = await connection.confirmTransaction(signature, 'confirmed');

            if (confirmation.value.err) {
              throw new Error(`Transaction ${i + 1} failed: ${JSON.stringify(confirmation.value.err)}`);
            }

            await new Promise((resolve) => setTimeout(resolve, 500));

            if (i < transactions.length - 1) {
              const { blockhash } = await connection.getLatestBlockhash('confirmed');
              transactions[i + 1].recentBlockhash = blockhash;
            }
          }
        }

        if (lastSignature) {
          rootStore.notificationsStore.success('Вывод успешен', `Транзакция вывода выполнена успешно`, lastSignature);
        }
      } catch (err: unknown) {
        console.error('Withdraw error:', err);
        const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка при выполнении вывода';
        setError(err);
        rootStore.notificationsStore.error('Ошибка вывода', errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [connection, publicKey, signTransaction, sendTx]
  );

  return { withdraw, loading, error };
}

