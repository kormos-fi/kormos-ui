import { Info } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface InfoTooltipProps {
  text: string
  iconClassName?: string
  contentClassName?: string
}

export const InfoTooltip = ({
  text,
  iconClassName = 'h-4 w-4 transition-colors cursor-help',
  contentClassName,
}: InfoTooltipProps) => {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center opacity-60 transition-opacity hover:opacity-100"
        >
          <Info className={iconClassName} color="#148ced" strokeWidth={2.5} />
        </button>
      </TooltipTrigger>
      <TooltipContent className={contentClassName}>
        <p className="text-sm leading-relaxed font-normal">{text}</p>
      </TooltipContent>
    </Tooltip>
  )
}
