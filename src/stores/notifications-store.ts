import { makeAutoObservable } from 'mobx';

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  txSignature?: string;
  duration?: number;
  timestamp: number;
}

export class NotificationsStore {
  notifications: Notification[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  add(notification: Omit<Notification, 'id' | 'timestamp'>): string {
    const id = `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const fullNotification: Notification = {
      ...notification,
      id,
      timestamp: Date.now(),
      duration: notification.duration ?? 5000,
    };

    this.notifications.push(fullNotification);

    // Автоматически удалить уведомление после duration
    if (fullNotification.duration && fullNotification.duration > 0) {
      setTimeout(() => {
        this.remove(id);
      }, fullNotification.duration);
    }

    return id;
  }

  remove(id: string): void {
    this.notifications = this.notifications.filter((n) => n.id !== id);
  }

  success(title: string, message: string, txSignature?: string): string {
    return this.add({
      type: 'success',
      title,
      message,
      txSignature,
    });
  }

  error(title: string, message: string, txSignature?: string): string {
    return this.add({
      type: 'error',
      title,
      message,
      txSignature,
      duration: 8000, // Ошибки показываем дольше
    });
  }

  info(title: string, message: string, txSignature?: string): string {
    return this.add({
      type: 'info',
      title,
      message,
      txSignature,
    });
  }

  warning(title: string, message: string, txSignature?: string): string {
    return this.add({
      type: 'warning',
      title,
      message,
      txSignature,
    });
  }

  clear(): void {
    this.notifications = [];
  }

  clearByType(type: NotificationType): void {
    this.notifications = this.notifications.filter((n) => n.type !== type);
  }
}

