/**
 * Root store для MobX
 * Здесь будут регистрироваться все stores приложения
 */

import { NotificationsStore } from './notifications-store';

export class RootStore {
  notificationsStore: NotificationsStore;

  constructor() {
    // Инициализация stores
    this.notificationsStore = new NotificationsStore();
  }
}

// Экспортируем singleton экземпляр
export const rootStore = new RootStore();

// Экспортируем отдельные stores для удобства
export { NotificationsStore } from './notifications-store';

