import { create } from 'zustand'

interface WalletSidebarState {
  isOpen: boolean
  open: () => void
  close: () => void
  toggle: () => void
}

const useWalletSidebarStore = create<WalletSidebarState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  toggle: () => set((state) => ({ isOpen: !state.isOpen })),
}))

export const useWalletSidebar = () => {
  const { isOpen, open, close, toggle } = useWalletSidebarStore()

  return {
    isOpen,
    open,
    close,
    toggle,
  }
}
