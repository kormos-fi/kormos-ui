import { useState, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { getProvider, getKormProgram } from '@/utils/anchor';
import { buildClaimTransactions } from '@/transactions/claim';
import { rootStore } from '@/stores';

export interface UseClaimParams {
  withdrawRequestPubkey: string;
}

export interface UseClaimReturn {
  claim: (params: UseClaimParams) => Promise<void>;
  loading: boolean;
  error: Error | null;
}

export function useClaim(): UseClaimReturn {
  const { connection } = useConnection();
  const { publicKey, signTransaction, sendTransaction: sendTx } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const claim = useCallback(
    async ({ withdrawRequestPubkey }: UseClaimParams) => {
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

        rootStore.notificationsStore.info('Подготовка транзакции', 'Строим транзакцию получения средств...');

        const transactions = await buildClaimTransactions(
          connection,
          program,
          new PublicKey(withdrawRequestPubkey),
          publicKey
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
          rootStore.notificationsStore.success('Получение средств успешно', `Транзакция получения средств выполнена успешно`, lastSignature);
        }
      } catch (err: unknown) {
        console.error('Claim error:', err);
        const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка при получении средств';
        setError(err);
        rootStore.notificationsStore.error('Ошибка получения средств', errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [connection, publicKey, signTransaction, sendTx]
  );

  return { claim, loading, error };
}

