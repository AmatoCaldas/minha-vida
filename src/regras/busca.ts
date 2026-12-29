import type { Banco, Registro } from '../dados/tipos'
import { colecoes, type Colecao } from '../modelo'
import { semAcento } from './formato'

/** Junta todo texto de um registro, inclusive listas e nomes de arquivos. */
function textoDe(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (Array.isArray(v)) return v.map(textoDe).join(' ')
  if (v && typeof v === 'object') return Object.values(v).map(textoDe).join(' ')
  return ''
}

// O registro é imutável: o texto pronto vale enquanto ele existir.
const cache = new WeakMap<Registro, string>()
function indice(r: Registro): string {
  const pronto = cache.get(r)
  if (pronto !== undefined) return pronto
  const novo = semAcento(textoDe(r.dados))
  cache.set(r, novo)
  return novo
}

export interface Resultado { colecao: Colecao; registros: Registro[]; total: number }

export function buscar(b: Banco, termo: string, porGrupo = 6): Resultado[] {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean)
  if (!palavras.length) return []
  return colecoes.flatMap((c) => {
    if (c.id === 'marcas' || c.id === 'tentativas') return []
    const achados = (b[c.id] ?? []).filter((r) => {
      const texto = `${semAcento(c.titulo(r.dados, b))} ${indice(r)}`
      return palavras.every((p) => texto.includes(p))
    })
    if (!achados.length) return []
    const ordenados = [...achados].sort((x, y) => y.atualizadoEm - x.atualizadoEm)
    return [{ colecao: c, registros: ordenados.slice(0, porGrupo), total: achados.length }]
  })
}
