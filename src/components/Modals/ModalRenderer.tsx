import { useModal } from '@/stores/modalStore'

export const ModalRenderer = () => {
  const { visible, ModalComponent, props } = useModal()

  if (!visible || !ModalComponent) return null

  return <ModalComponent {...(props || {})} />
}
