import { FC } from 'react'

import { ChevronDown } from 'lucide-react'

import { Token } from '@/constants/tokens'
import { cn } from '@/utils/common'

import { Button } from '../Buttons/Button'

interface InputButtonsControllerProps {
  onHalf: () => void
  onMax: () => void
  disabled?: boolean
}

export const InputButtonsController: FC<InputButtonsControllerProps> = ({
  onHalf,
  onMax,
  disabled = false,
}) => {
  return (
    <div className="flex gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={onHalf}
        disabled={disabled}
        className="w-[52px] rounded-lg"
      >
        <span className="text-xs text-white">Half</span>
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={onMax}
        disabled={disabled}
        className="w-[52px] rounded-lg"
      >
        <span className="text-xs text-white">Max</span>
      </Button>
    </div>
  )
}

interface TokenSelectButtonProps {
  selectedToken: Token
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
}

export const TokenSelectButton: FC<TokenSelectButtonProps> = ({
  selectedToken,
  isOpen,
  setIsOpen,
}) => {
  return (
    <div className="relative flex min-w-[112px] justify-end">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-3 py-2"
      >
        <img src={selectedToken.icon} className="size-4" />
        <span className="text-sm text-white">{selectedToken.symbol}</span>
        <ChevronDown
          width={16}
          height={16}
          className={cn(isOpen && 'rotate-180', 'min-h-[16px] min-w-[16px]')}
          color="white"
        />
      </button>
    </div>
  )
}
