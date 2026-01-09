# Структура проекта

## Абсолютные импорты

В проекте настроены абсолютные импорты через алиас `@`, который указывает на папку `src`.

### Использование

Вместо относительных путей:
```typescript
import { Layout } from '../../../components/layout/layout';
import { Button } from '../../ui/button';
```

Используйте абсолютные пути:
```typescript
import { Layout } from '@/components/layout/layout';
import { Button } from '@/components/ui/button';
```

### Примеры

```typescript
// Импорт компонентов
import { Button, Input, Card } from '@/components/ui';
import { Layout } from '@/components/layout/layout';

// Импорт страниц
import { HomePage } from '@/pages/home-page';

// Импорт конфигурации
import { getRpcEndpoint } from '@/config/rpc';

// Импорт стилей (в SCSS файлах)
@use '@/styles/colors' as colors;
```

### Настройка

Абсолютные импорты настроены в:
- `vite.config.ts` - для сборщика Vite
- `tsconfig.app.json` - для TypeScript

