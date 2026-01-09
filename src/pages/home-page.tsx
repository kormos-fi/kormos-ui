import React from 'react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import styles from './home-page.module.scss';

export const HomePage: React.FC = () => {
  return (
    <div className={styles.homePage}>
      <div className={styles.container}>
        <h1 className={styles.title}>Kormos Protocol</h1>
        <p className={styles.subtitle}>
          Стейкинг и управление активами на блокчейне Solana
        </p>
        
        <div className={styles.walletSection}>
          <WalletMultiButton />
        </div>

        <div className={styles.content}>
          <div className={styles.section}>
            <h2>Выбор роли</h2>
            <p>Выберите роль для участия в протоколе</p>
          </div>

          <div className={styles.section}>
            <h2>Выбор срока</h2>
            <p>Укажите срок стейкинга</p>
          </div>

          <div className={styles.section}>
            <h2>Стейкинг</h2>
            <p>Заблокируйте свои токены и получайте доход</p>
          </div>
        </div>
      </div>
    </div>
  );
};

