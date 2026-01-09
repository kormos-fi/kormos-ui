import { useState, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { getProvider, getKormProgram } from '@/utils/anchor';
import { buildDepositTransactions } from '@/transactions/deposit';
import { rootStore } from '@/stores';

export interface UseDepositParams {
  poolKey: string;
  amount: string;
  userTier: number;
}

export interface UseDepositReturn {
  deposit: (params: UseDepositParams) => Promise<void>;
  loading: boolean;
  error: Error | null;
}

export function useDeposit(): UseDepositReturn {
  const { connection } = useConnection();
  const { publicKey, signTransaction, sendTransaction: sendTx } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const deposit = useCallback(
    async ({ poolKey, amount, userTier }: UseDepositParams) => {
      if (!publicKey || !signTransaction) {
        rootStore.notificationsStore.error(
          'Ошибка',
          'Кошелек не подключен'
        );
        return;
      }

      setLoading(true);
      setError(null);

      try {
        // Создать provider и program
        const wallet = { publicKey, signTransaction } as import('@solana/wallet-adapter-react').AnchorWallet;
        const provider = getProvider(connection, wallet);
        const program = await getKormProgram(provider);

        // Построить транзакции
        rootStore.notificationsStore.info(
          'Подготовка транзакции',
          'Строим транзакцию депозита...'
        );

        const transactions = await buildDepositTransactions(
          connection,
          program,
          new PublicKey(poolKey),
          publicKey,
          amount,
          userTier
        );

        console.log(`Built ${transactions.length} transaction(s)`);

        // Отправить транзакции последовательно
        let lastSignature: string | null = null;

        for (let i = 0; i < transactions.length; i++) {
          const tx = transactions[i];
          const isLast = i === transactions.length - 1;

          if (transactions.length > 1 && i === 0) {
            rootStore.notificationsStore.info(
              'Обновление данных',
              'Отправка транзакции обновления...'
            );
          }

          // Отправить транзакцию
          const signature = await sendTx(tx, connection, {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
          });

          lastSignature = signature;
          console.log(`✅ TX${i + 1} sent! Signature: ${signature}`);

          // Подождать подтверждения
          if (!isLast) {
            rootStore.notificationsStore.info(
              'Ожидание подтверждения',
              `Ожидание подтверждения транзакции ${i + 1}...`
            );

            const confirmation = await connection.confirmTransaction(
              signature,
              'confirmed'
            );

            if (confirmation.value.err) {
              throw new Error(
                `Transaction ${i + 1} failed: ${JSON.stringify(confirmation.value.err)}`
              );
            }

            // Небольшая задержка для обновления состояния
            await new Promise((resolve) => setTimeout(resolve, 500));

            // Обновить blockhash для следующей транзакции
            if (i < transactions.length - 1) {
              const { blockhash } = await connection.getLatestBlockhash('confirmed');
              transactions[i + 1].recentBlockhash = blockhash;
            }
          }
        }

        if (lastSignature) {
          rootStore.notificationsStore.success(
            'Депозит успешен',
            `Транзакция депозита выполнена успешно`,
            lastSignature
          );
        }
      } catch (err: unknown) {
        console.error('Deposit error:', err);
        const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка при выполнении депозита';
        setError(err);
        rootStore.notificationsStore.error(
          'Ошибка депозита',
          errorMessage
        );
      } finally {
        setLoading(false);
      }
    },
    [connection, publicKey, signTransaction, sendTx]
  );

  return { deposit, loading, error };
}

