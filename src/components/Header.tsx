import { NavLink, useNavigate } from 'react-router-dom'

import { Logo } from '@/assets'

import { ConnectWalletButton } from './Buttons/ConnectWalletButton'

const NAV_ITEMS = [
  { path: '/earn', label: 'Earn' },
  { path: '/lock', label: 'Lock' },
  { path: '/portfolio', label: 'Portfolio' },
] as const

export const Header = () => {
  const navigate = useNavigate()

  return (
    <div className="sticky top-0 z-50 p-0 md:p-6">
      <header className="relative flex w-full flex-col bg-blue-950 px-3 py-3 pb-0 md:flex-row md:items-center md:justify-between md:gap-0 md:rounded-3xl md:px-4 md:py-4 md:pb-4">
        <div className="flex w-full items-center justify-between md:w-auto md:justify-start md:gap-4">
          <div className="flex items-center gap-3 md:gap-4">
            <Logo onClick={() => navigate('/')} className="h-6 w-[62px] cursor-pointer md:w-auto" />
            <span className="text-sm text-white md:text-base">
              <span className="md:hidden">TVL: $48.5M</span>
              <span className="hidden md:inline">TVL: $48.5M</span>
            </span>
          </div>

          <ConnectWalletButton className="py-1.5 text-xs md:hidden" />
        </div>

        <nav className="mt-2 flex items-center justify-center gap-2 md:mt-0 md:gap-8">
          {NAV_ITEMS.map(({ path, label }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) =>
                `relative cursor-pointer px-3 py-2 text-sm font-semibold transition-colors md:px-4 md:py-2 md:text-base ${
                  isActive ? 'text-blue-100' : 'text-white hover:text-blue-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {label}
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-blue-100 md:bottom-[-16px] md:h-[1px]" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <ConnectWalletButton className="hidden md:block md:w-auto" />
      </header>
    </div>
  )
}
