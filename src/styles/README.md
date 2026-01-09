# Цветовая схема

Файл `_colors.scss` содержит все цвета, используемые в приложении.

## Использование

Импортируйте цветовую схему в начале вашего SCSS файла:

```scss
@use '../styles/colors' as colors;
```

Затем используйте цвета одним из способов:

### Способ 1: Прямой доступ к переменным (рекомендуется)

```scss
.my-element {
  color: colors.$text-primary;
  background-color: colors.$background;
  border: 1px solid colors.$border;
}
```

### Способ 2: Использование функции color() с map

```scss
.my-element {
  color: colors.color('text-primary');
  background-color: colors.color('background');
}
```

## Доступные цвета

### Основные
- `$white`, `$black`

### Серые оттенки
- `$gray-50` до `$gray-900`

### Бренд
- `$primary`, `$primary-light`, `$primary-dark`

### Акценты
- `$accent`, `$accent-hover`

### Статусы
- `$success`, `$success-light`
- `$warning`, `$warning-light`
- `$error`, `$error-light`
- `$info`, `$info-light`

### Solana цвета
- `$solana-green`
- `$solana-purple`
- `$solana-blue`

### UI элементы
- `$background`, `$background-secondary`
- `$text-primary`, `$text-secondary`, `$text-muted`
- `$border`, `$border-light`

### Ссылки
- `$link`, `$link-hover`, `$link-visited`

## Примеры

```scss
@use '../styles/colors' as colors;

.button {
  background-color: colors.$primary;
  color: colors.$white;
  border: 1px solid colors.$border;
  
  &:hover {
    background-color: colors.$primary-light;
  }
}

.error-message {
  color: colors.$error;
  background-color: colors.$error-light;
}

.solana-themed {
  background: linear-gradient(
    to right,
    colors.$solana-green,
    colors.$solana-blue
  );
}
```

