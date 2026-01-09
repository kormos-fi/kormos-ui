import React from 'react';
import styles from './about-page.module.scss';

export const AboutPage: React.FC = () => {
  return (
    <div className={styles.aboutPage}>
      <div className={styles.container}>
        <h1 className={styles.title}>О проекте</h1>
        <div className={styles.content}>
          <section className={styles.section}>
            <h2>Kormos Protocol</h2>
            <p>
              Kormos Protocol - это децентрализованный протокол для стейкинга и управления активами
              на блокчейне Solana. Протокол позволяет пользователям блокировать токены на различные
              сроки и получать пассивный доход.
            </p>
          </section>

          <section className={styles.section}>
            <h2>Возможности</h2>
            <ul>
              <li>Стейкинг токенов на различные сроки</li>
              <li>Выбор роли для участия в протоколе</li>
              <li>Прозрачная система начисления вознаграждений</li>
              <li>Безопасное хранение активов в смарт-контрактах</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2>Технологии</h2>
            <p>
              Протокол построен на блокчейне Solana с использованием смарт-контрактов Anchor.
              Фронтенд использует React, MobX для управления состоянием и современные инструменты
              разработки.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

