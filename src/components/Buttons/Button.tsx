import { FC } from 'react'

import { cn } from '@/utils/common'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary'
  size?: 'sm' | 'md'
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export const Button: FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  disabled,
  className,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-200'

  const variantStyles = {
    primary: 'bg-blue-gradient-interactive text-white',
    secondary: 'bg-blue-600 text-white hover:bg-blue-400',
    tertiary: 'bg-blue-900 text-white hover:bg-blue-700 rounded-lg',
  }

  const sizeStyles = {
    md: 'px-6 py-2 rounded-2xl',
    sm: 'px-3 py-[5px] text-xs rounded-lg',
  }

  const disabledStyles = disabled
    ? variant === 'secondary'
      ? 'opacity-30 cursor-not-allowed pointer-events-none'
      : 'opacity-50 cursor-not-allowed pointer-events-none'
    : ''

  return (
    <button
      className={cn(
        baseStyles,
        sizeStyles[size],
        variantStyles[variant],
        disabledStyles,
        className,
      )}
      disabled={disabled}
      {...props}
    >
      {leftIcon && <span className="h-4 w-4">{leftIcon}</span>}
      {children}
      {rightIcon && <span className="h-4 w-4">{rightIcon}</span>}
    </button>
  )
}
