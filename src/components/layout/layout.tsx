import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import styles from './layout.module.scss';
import cn from 'classnames';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <nav className={styles.nav}>
            <Link
              to="/"
              className={cn(styles.navLink, {
                [styles.active]: location.pathname === '/',
              })}
            >
              Главная
            </Link>
            <Link
              to="/about"
              className={cn(styles.navLink, {
                [styles.active]: location.pathname === '/about',
              })}
            >
              О проекте
            </Link>
          </nav>
          <div className={styles.walletButton}>
            <WalletMultiButton />
          </div>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
};

