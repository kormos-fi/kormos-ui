import React from 'react';
import cn from 'classnames';
import styles from './typography.module.scss';

export type TypographyVariant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'body1'
  | 'body2'
  | 'caption'
  | 'overline';

export type TypographyAlign = 'left' | 'center' | 'right' | 'justify';

export interface TypographyProps {
  variant?: TypographyVariant;
  align?: TypographyAlign;
  color?: 'primary' | 'secondary' | 'muted' | 'error' | 'success';
  as?: React.ElementType;
  children: React.ReactNode;
  className?: string;
  bold?: boolean;
  italic?: boolean;
}

export const Typography: React.FC<TypographyProps> = ({
  variant = 'body1',
  align = 'left',
  color = 'primary',
  as,
  children,
  className,
  bold = false,
  italic = false,
}) => {
  const Component = as || (variant.startsWith('h') ? variant : 'p');

  return (
    <Component
      className={cn(
        styles.typography,
        styles[variant],
        styles[`align-${align}`],
        styles[`color-${color}`],
        {
          [styles.bold]: bold,
          [styles.italic]: italic,
        },
        className
      )}
    >
      {children}
    </Component>
  );
};

