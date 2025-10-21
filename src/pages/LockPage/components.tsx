import { InfoTooltip } from '@/components/InfoTooltip'
import { Slider } from '@/components/ui/slider'

import { cn } from '@/utils/common'

import { type LockPeriod, SLIDER_MARKS } from './constants'

interface SectionLabelsProps {
  exitTimerLabel: string
}

export const SectionLabels = ({ exitTimerLabel }: SectionLabelsProps) => {
  return (
    <div className="mb-2 flex items-center justify-between">
      <div className="flex items-center gap-1">
        <span className="text-xs text-blue-500">{exitTimerLabel}</span>
        <InfoTooltip text={exitTimerLabel} />
      </div>
    </div>
  )
}

interface PeriodButtonProps {
  period: LockPeriod
  isSelected: boolean
  onClick: () => void
}

export const PeriodButton = ({ period, isSelected, onClick }: PeriodButtonProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex-1 cursor-pointer rounded-2xl border px-3 py-2 transition-all',
        isSelected ? 'border-transparent bg-blue-600' : 'border-blue-400 bg-blue-800',
      )}
    >
      <div className="flex flex-col items-center font-normal">
        <div
          className={cn(
            'text-base transition-colors',
            isSelected ? 'text-white' : 'text-blue-50 group-hover:text-white',
          )}
        >
          {period.label}
        </div>
        <div
          className={cn(
            'text-sm transition-colors',
            isSelected ? 'text-white' : 'text-blue-50 group-hover:text-white',
          )}
        >
          {period.apy}% APY
        </div>
      </div>
    </button>
  )
}

interface PeriodSliderProps {
  value: number[]
  onValueChange: (value: number[]) => void
}

export const PeriodSlider = ({ value, onValueChange }: PeriodSliderProps) => {
  return (
    <div className="mb-8 px-2">
      <Slider
        value={value}
        onValueChange={onValueChange}
        min={0}
        max={3}
        step={1}
        className="w-full cursor-pointer"
      />
      <div className="mt-2 flex justify-between">
        {SLIDER_MARKS.map((mark: { value: number; label: string }) => (
          <span
            key={mark.value}
            className={cn(
              'text-xs font-normal',
              value[0] === mark.value ? 'text-blue-100' : 'text-blue-400',
            )}
          >
            {mark.label}
          </span>
        ))}
      </div>
    </div>
  )
}

interface StatItemProps {
  label: string
  value?: string
}

const StatItem = ({ label, value, tooltipText }: StatItemProps & { tooltipText?: string }) => {
  return (
    <div className="flex items-center gap-1">
      <span className="text-xs text-blue-500">{label}</span>
      {value && <span className="text-xs text-white">{value}</span>}
      <InfoTooltip text={tooltipText || label} />
    </div>
  )
}

interface StatsSectionProps {
  netAPY: number
}

export const StatsSection = ({ netAPY }: StatsSectionProps) => {
  return (
    <div className="flex items-center justify-between">
      <StatItem
        label="Net APY"
        value={`${netAPY.toFixed(2)}%`}
        tooltipText="Projected return based on trailing 7-day average yield"
      />
      <StatItem
        label="Junior Tranche"
        tooltipText="Time-locked deposits act as a junior tranche in the protocol and absorb all losses in the underlying protocols in exchange for higher yield"
      />
    </div>
  )
}
