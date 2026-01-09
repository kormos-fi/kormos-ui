# UI Components

Библиотека компонентов дизайн-системы приложения Kormos.

Все компоненты используют цветовую схему из `src/styles/_colors.scss` и следуют единым стилям.

## Установка и использование

Все компоненты экспортируются из центрального файла:

```typescript
import { Button, Input, Card, Modal, Typography, Badge, Alert, Select } from '@/components/ui';
```

## Компоненты

### Button

Кнопка с различными вариантами стилей и размеров.

```tsx
import { Button } from '@/components/ui';

<Button variant="primary" size="medium" onClick={handleClick}>
  Нажми меня
</Button>
```

**Props:**
- `variant`: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
- `size`: 'small' | 'medium' | 'large'
- `fullWidth`: boolean
- `loading`: boolean
- `disabled`: boolean

### Input

Поле ввода с поддержкой label, error и иконок.

```tsx
import { Input } from '@/components/ui';

<Input
  label="Email"
  type="email"
  placeholder="Введите email"
  error="Неверный формат"
  leftIcon={<Icon />}
/>
```

**Props:**
- `label`: string
- `error`: string
- `helperText`: string
- `fullWidth`: boolean
- `leftIcon`: ReactNode
- `rightIcon`: ReactNode

### Card

Карточка для отображения контента.

```tsx
import { Card } from '@/components/ui';

<Card variant="elevated" padding="medium">
  <h3>Заголовок</h3>
  <p>Содержимое карточки</p>
</Card>
```

**Props:**
- `variant`: 'default' | 'elevated' | 'outlined'
- `padding`: 'none' | 'small' | 'medium' | 'large'
- `onClick`: () => void (делает карточку кликабельной)

### Modal

Модальное окно.

```tsx
import { Modal, Button } from '@/components/ui';

<Modal
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  title="Заголовок модального окна"
  size="medium"
>
  <p>Содержимое модального окна</p>
</Modal>
```

**Props:**
- `isOpen`: boolean
- `onClose`: () => void
- `title`: string
- `size`: 'small' | 'medium' | 'large' | 'fullscreen'
- `showCloseButton`: boolean
- `footer`: ReactNode

### Typography

Текстовые компоненты с различными стилями.

```tsx
import { Typography } from '@/components/ui';

<Typography variant="h1" align="center" color="primary">
  Заголовок
</Typography>
```

**Props:**
- `variant`: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'body1' | 'body2' | 'caption' | 'overline'
- `align`: 'left' | 'center' | 'right' | 'justify'
- `color`: 'primary' | 'secondary' | 'muted' | 'error' | 'success'
- `as`: React.ElementType (для изменения HTML тега)
- `bold`: boolean
- `italic`: boolean

### Badge

Бейдж для отображения меток и статусов.

```tsx
import { Badge } from '@/components/ui';

<Badge variant="success" size="medium">
  Активен
</Badge>
```

**Props:**
- `variant`: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info'
- `size`: 'small' | 'medium' | 'large'

### Alert

Компонент уведомлений.

```tsx
import { Alert } from '@/components/ui';

<Alert variant="error" title="Ошибка" onClose={handleClose}>
  Произошла ошибка при выполнении операции
</Alert>
```

**Props:**
- `variant`: 'success' | 'warning' | 'error' | 'info'
- `title`: string
- `onClose`: () => void

### Select

Выпадающий список.

```tsx
import { Select } from '@/components/ui';

<Select
  label="Выберите опцию"
  options={[
    { value: '1', label: 'Опция 1' },
    { value: '2', label: 'Опция 2' },
  ]}
  placeholder="Выберите..."
/>
```

**Props:**
- `label`: string
- `error`: string
- `helperText`: string
- `fullWidth`: boolean
- `options`: SelectOption[]
- `placeholder`: string

## Стилизация

Все компоненты используют модули SCSS и цветовую схему. Для кастомизации:

1. Используйте проп `className` для добавления дополнительных классов
2. Модифицируйте цвета в `src/styles/_colors.scss`
3. Расширяйте стили компонентов через CSS модули

