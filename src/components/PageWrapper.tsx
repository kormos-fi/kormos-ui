import { type ReactNode } from 'react'

import { cn } from '@/utils/common'

import { PageHeader } from './PageHeader'

type MaxWidthVariant = 'lg' | '3xl' | '2xl'

const maxWidthClasses: Record<MaxWidthVariant, string> = {
  lg: 'max-w-lg',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
}

interface PageWrapperProps {
  title?: string
  subtitle?: string
  maxWidth?: MaxWidthVariant
  children: ReactNode
}

export const PageWrapper = ({ title, subtitle, maxWidth = 'lg', children }: PageWrapperProps) => {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-0 md:px-4">
      <div className={cn('w-full', maxWidthClasses[maxWidth])}>
        {title && subtitle && <PageHeader title={title} subtitle={subtitle} />}
        {children}
      </div>
    </div>
  )
}
