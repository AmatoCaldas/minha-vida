import type { Banco, Dados, Registro } from '../src/dados/tipos'

let relogio = 1
export const reg = (colecao: string, id: string, dados: Dados): Registro => ({ id, colecao, criadoEm: relogio, atualizadoEm: relogio++, dados })
export const montar = (...rs: Registro[]): Banco => {
  const b: Record<string, Registro[]> = {}
  for (const r of rs) (b[r.colecao] ??= []).push(r)
  return b
}
