import { useState, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { getProvider, getKormProgram } from '@/utils/anchor';
import { buildCancelTransaction } from '@/transactions/cancel';
import { rootStore } from '@/stores';

export interface UseCancelParams {
  withdrawRequestPubkey: string;
}

export interface UseCancelReturn {
  cancel: (params: UseCancelParams) => Promise<void>;
  loading: boolean;
  error: Error | null;
}

export function useCancel(): UseCancelReturn {
  const { connection } = useConnection();
  const { publicKey, signTransaction, sendTransaction: sendTx } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const cancel = useCallback(
    async ({ withdrawRequestPubkey }: UseCancelParams) => {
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

        rootStore.notificationsStore.info('Подготовка транзакции', 'Строим транзакцию отмены...');

        const transaction = await buildCancelTransaction(
          connection,
          program,
          new PublicKey(withdrawRequestPubkey),
          publicKey
        );

        const signature = await sendTx(transaction, connection, {
          skipPreflight: false,
          preflightCommitment: 'confirmed',
        });

        console.log(`✅ Cancel TX sent! Signature: ${signature}`);

        rootStore.notificationsStore.success('Отмена успешна', `Запрос на вывод отменен успешно`, signature);
      } catch (err: unknown) {
        console.error('Cancel error:', err);
        const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка при отмене запроса';
        setError(err);
        rootStore.notificationsStore.error('Ошибка отмены', errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [connection, publicKey, signTransaction, sendTx]
  );

  return { cancel, loading, error };
}

