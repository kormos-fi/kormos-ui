import { observer } from 'mobx-react-lite';
import { rootStore } from '@/stores';
import { Alert } from '@/components/ui';
import { openExplorerTx } from '@/utils/explorer';
import styles from './notifications.module.scss';

export const Notifications = observer(() => {
  const { notifications } = rootStore.notificationsStore;

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div className={styles.container}>
      {notifications.map((notification) => (
        <Alert
          key={notification.id}
          variant={notification.type}
          title={notification.title}
          onClose={() => rootStore.notificationsStore.remove(notification.id)}
          className={styles.notification}
        >
          <div className={styles.content}>
            <p>{notification.message}</p>
            {notification.txSignature && (
              <button
                className={styles.explorerLink}
                onClick={() => openExplorerTx(notification.txSignature!)}
                type="button"
              >
                Открыть в Explorer
              </button>
            )}
          </div>
        </Alert>
      ))}
    </div>
  );
});

