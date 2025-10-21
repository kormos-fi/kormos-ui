import {
  keepSingleDot,
  normalizeLeadingZeros,
  removeLeadingDot,
  sanitizeNumeric,
} from '@/utils/formatInputs'

//? Composes all formatting steps (except sanitizeInput, which should be handled by NumericInput)
export const formatAmount = (raw: string): string => {
  return [sanitizeNumeric, removeLeadingDot, normalizeLeadingZeros, keepSingleDot].reduce(
    (val, fn) => fn(val),
    raw,
  )
}
