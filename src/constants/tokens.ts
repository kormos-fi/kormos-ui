export interface Token {
  symbol: string
  name: string
  icon?: string
  mintAddress: string
}

export const USDC_MINT_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export const USDC_TOKEN: Token = {
  symbol: 'USDC',
  name: 'USD Coin',
  icon: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
  mintAddress: USDC_MINT_ADDRESS,
}

export const KUSD_TOKEN: Token = {
  symbol: 'kUSD',
  name: 'Kormos USD',
  icon: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
  mintAddress: 'KUSD_PLACEHOLDER_ADDRESS',
}
