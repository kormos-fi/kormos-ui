import { type FC } from 'react'

import { create } from 'zustand'

interface ModalState {
  ModalComponent: FC<Record<string, unknown>> | null
  props: object | undefined
  open: (Component: FC<Record<string, unknown>>, props?: object) => void
  close: () => void
}

export const useModalStore = create<ModalState>((set) => ({
  ModalComponent: null,
  props: undefined,
  open: (Component, props) => set({ ModalComponent: Component, props }),
  close: () => set({ ModalComponent: null, props: undefined }),
}))

export const useModal = () => {
  const { ModalComponent, props, open, close } = useModalStore()

  return {
    visible: Boolean(ModalComponent),
    ModalComponent,
    props,
    open,
    close,
  }
}
