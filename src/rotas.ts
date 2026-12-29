import { useSyncExternalStore } from 'react'

const assinar = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}
const caminho = () => location.hash.replace(/^#\/?/, '')

/** Rota atual em partes: "#/c/livros" vira ["c", "livros"]. */
export const useRota = (): string[] => useSyncExternalStore(assinar, caminho).split('/').map(decodeURIComponent)
export const ir = (destino: string) => void (location.hash = `#/${destino}`)
export const voltar = () => (history.length > 1 ? history.back() : ir(''))
