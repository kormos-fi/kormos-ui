// Only allows numbers and dot (with comma replacement for iPhone compatibility)
export const sanitizeNumeric = (input: string) => input.replace(/,/g, '.').replace(/[^0-9.]/g, '')

// Removes leading dot
export const removeLeadingDot = (input: string): string =>
  input.startsWith('.') ? input.slice(1) : input

// Removes unnecessary leading zeros (except for 0 and 0.)
export const normalizeLeadingZeros = (input: string): string => {
  if (input.length > 1 && input.startsWith('0') && input[1] !== '.') {
    return input.replace(/^0+/, '') || '0'
  }
  return input
}

// Keeps only one dot (the first one)
export const keepSingleDot = (input: string): string => {
  const [head, ...rest] = input.split('.')
  return rest.length > 0 ? `${head}.${rest.join('')}` : input
}

// Trims to max length
export const trimToMaxLength = (input: string, maxLength: number): string =>
  input.slice(0, maxLength)

/**
 * Removes unnecessary trailing zeros from a decimal number string.
 * If the number ends with a decimal point after removing zeros, the point is also removed.
 *
 * @example
 * formatTrailingZeros("123.4500") // Returns "123.45"
 * formatTrailingZeros("123.0000") // Returns "123"
 * formatTrailingZeros("123.")     // Returns "123"
 */
export const formatTrailingZeros = (value: string) =>
  value.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
