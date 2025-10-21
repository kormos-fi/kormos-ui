import { FC, ReactNode } from 'react'

import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react'
import toast, { ToastBar, Toaster } from 'react-hot-toast'

import { cn } from '@/utils/common'

import { Button } from '../Buttons/Button'

interface ToastProviderProps {
  children: ReactNode
}

export const ToastProvider: FC<ToastProviderProps> = ({ children }) => {
  return (
    <>
      {children}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 5000,
          style: {
            background: 'transparent',
            boxShadow: 'none',
            padding: 0,
          },
        }}
      >
        {(t) => (
          <ToastBar toast={t} style={{ padding: 0 }}>
            {({ message }) => {
              const isLoading = t.type === 'loading'
              const isSuccess = t.type === 'success'
              const isError = t.type === 'error'

              const borderColor = isLoading
                ? 'border-blue-200'
                : isSuccess
                  ? 'border-green-100'
                  : 'border-red-100'

              const base = 'bg-blue-800 flex items-center gap-1 p-3 rounded-[20px] border-1'
              const baseIcon = 'w-6 h-6 rounded-full flex items-center justify-center'

              return (
                <div
                  className={cn(
                    base,
                    borderColor,
                    'max-w-[400px] min-w-[300px]',
                    'animate-in slide-in-from-right-full',
                  )}
                >
                  {/* Icon */}
                  <div className="flex-shrink-0">
                    {isLoading && (
                      <div className={cn(baseIcon, 'bg-blue-200')}>
                        <Loader2 className="size-6 animate-spin text-blue-800" />
                      </div>
                    )}
                    {isSuccess && (
                      <div className={cn(baseIcon)}>
                        <CheckCircle2 className="size-6 text-green-100" />
                      </div>
                    )}
                    {isError && (
                      <div className={cn(baseIcon, 'bg-red-100')}>
                        <AlertCircle className="size-6 text-blue-800" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-base font-normal text-white">{message}</div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={(event) => {
                        event.stopPropagation()
                        toast.dismiss(t.id)
                      }}
                      className="rounded-lg p-1.5"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            }}
          </ToastBar>
        )}
      </Toaster>
    </>
  )
}
