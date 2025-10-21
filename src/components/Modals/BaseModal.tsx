import { type FC, type ReactNode } from 'react'

import { XIcon } from 'lucide-react'

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { useModal } from '@/stores/modalStore'
import { cn } from '@/utils/common'

import { Button } from '../Buttons/Button'

interface BaseModalProps {
  children: ReactNode
  title?: string
  className?: string
  onClose?: () => void
}

export const BaseModal: FC<BaseModalProps> = ({ children, title, className, onClose }) => {
  const { visible, close } = useModal()

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (onClose) {
        onClose()
      }
      close()
    }
  }

  return (
    <Dialog open={visible} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          'max-w-lg rounded-3xl border-blue-700 bg-blue-950 p-4 md:p-6',
          'overflow-visible',
          className,
        )}
        showCloseButton={false}
      >
        <DialogHeader className="mb-6 flex-row items-center justify-between gap-4 space-y-0">
          {title && (
            <DialogTitle className="text-2xl font-semibold text-white">{title}</DialogTitle>
          )}

          <DialogClose className="ml-auto">
            <Button variant="secondary" size="sm" className="p-2">
              <XIcon className="size-4" />
            </Button>
          </DialogClose>
        </DialogHeader>

        <div>{children}</div>
      </DialogContent>
    </Dialog>
  )
}
