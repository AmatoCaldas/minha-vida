import { useSyncExternalStore } from 'react'
import { bd } from './banco'
import type { Banco, Dados, Registro } from './tipos'
import { colecao as obterColecao, colecoes } from '../modelo'

/** Memória da tela: o IndexedDB é a fonte da verdade e só depois dele a memória muda. */
let banco: Banco = {}
let config: Readonly<Record<string, unknown>> = {}
const ouvintes = new Set<() => void>()
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('minha-vida')

const avisar = () => ouvintes.forEach((f) => f())
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}

export const obterBanco = () => banco
export const obterConfig = () => config
export const useBanco = () => useSyncExternalStore(assinar, obterBanco)
export const useConfig = () => useSyncExternalStore(assinar, obterConfig)

export async function carregar(): Promise<void> {
  const [registros, linhas] = await Promise.all([bd.registros.toArray(), bd.config.toArray()])
  const novo: Record<string, Registro[]> = {}
  for (const r of registros) {
    if (r.excluidoEm) continue
    ;(novo[r.colecao] ??= []).push(r)
  }
  banco = novo
  config = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]))
  avisar()
}

if (canal) canal.onmessage = () => void carregar()

function aplicar(gravados: readonly Registro[]) {
  const novo: Record<string, readonly Registro[]> = { ...banco }
  for (const r of gravados) {
    const outros = (novo[r.colecao] ?? []).filter((x) => x.id !== r.id)
    novo[r.colecao] = r.excluidoEm ? outros : [...outros, r]
  }
  banco = novo
  avisar()
  canal?.postMessage('mudou')
}

export const novoId = (): string => crypto.randomUUID()

export interface Gravacao {
  colecao: string
  dados: Dados
  id?: string
}

/** Grava tudo ou nada. Edições guardam a versão anterior no histórico. */
export async function salvarVarios(gravacoes: readonly Gravacao[]): Promise<Registro[]> {
  const agora = Date.now()
  const gravados = await bd.transaction('rw', bd.registros, bd.versoes, async () => {
    const lista: Registro[] = []
    for (const g of gravacoes) {
      const anterior = g.id ? await bd.registros.get(g.id) : undefined
      if (anterior) {
        await bd.versoes.add({ registroId: anterior.id, em: anterior.atualizadoEm, dados: anterior.dados })
      }
      lista.push({
        id: anterior?.id ?? g.id ?? novoId(),
        colecao: g.colecao,
        criadoEm: anterior?.criadoEm ?? agora,
        atualizadoEm: agora,
        dados: g.dados,
      })
    }
    await bd.registros.bulkPut(lista)
    return lista
  })
  aplicar(gravados)
  return gravados
}

export async function salvar(colecao: string, dados: Dados, id?: string): Promise<Registro> {
  const [r] = await salvarVarios([{ colecao, dados, id }])
  return r
}

/** Altera só alguns campos de um registro existente. */
export const ajustar = (r: Registro, mudancas: Dados): Promise<Registro> =>
  salvar(r.colecao, { ...r.dados, ...mudancas }, r.id)

/** Registros que citam o registro dado em algum campo de referência. */
export function citacoes(b: Banco, r: Registro): Registro[] {
  return colecoes.flatMap((c) => {
    const campos = c.campos.filter((f) => f.ref === r.colecao)
    if (!campos.length) return []
    return (b[c.id] ?? []).filter((x) =>
      campos.some((f) => (Array.isArray(x.dados[f.id]) ? x.dados[f.id].includes(r.id) : x.dados[f.id] === r.id)),
    )
  })
}

function comFilhos(b: Banco, r: Registro): Registro[] {
  const filhos = (obterColecao(r.colecao).filhos ?? [])
    .filter((f) => !f.soVinculo)
    .flatMap((f) => (b[f.colecao] ?? []).filter((x) => x.dados[f.campo] === r.id))
  return [r, ...filhos.flatMap((f) => comFilhos(b, f))]
}

export class ExclusaoBloqueada extends Error {}

/** Manda para a lixeira o registro e o que só existe dentro dele. */
export async function excluir(r: Registro): Promise<void> {
  const def = obterColecao(r.colecao)
  if (def.protegida) {
    const usos = citacoes(banco, r).length
    if (usos) {
      throw new ExclusaoBloqueada(
        `Há ${usos} ${usos === 1 ? 'registro ligado' : 'registros ligados'} a “${def.titulo(r.dados, banco)}”. ` +
          'Excluir mudaria seus totais antigos. Marque como arquivado para tirar das listas.',
      )
    }
  }
  const agora = Date.now()
  const alvos = [...new Map(comFilhos(banco, r).map((x) => [x.id, x])).values()].map((x) => ({
    ...x,
    excluidoEm: agora,
  }))
  await bd.registros.bulkPut(alvos)
  aplicar(alvos)
}

export const listarLixeira = async (): Promise<Registro[]> =>
  (await bd.registros.where('excluidoEm').above(0).toArray()).sort((a, b) => b.excluidoEm! - a.excluidoEm!)

/** Traz de volta o registro e tudo que foi excluído na mesma ação. */
export async function restaurar(r: Registro): Promise<void> {
  const lote = await bd.registros.where('excluidoEm').equals(r.excluidoEm!).toArray()
  const voltam = lote.map(({ excluidoEm: _, ...x }) => ({ ...x, atualizadoEm: Date.now() }) as Registro)
  await bd.registros.bulkPut(voltam)
  aplicar(voltam)
}

/** Apaga de vez o que está na lixeira, com o histórico dos registros. */
export async function esvaziarLixeira(): Promise<void> {
  const ids = (await listarLixeira()).map((r) => r.id)
  await bd.transaction('rw', bd.registros, bd.versoes, async () => {
    await bd.versoes.where('registroId').anyOf(ids).delete()
    await bd.registros.bulkDelete(ids)
  })
}

export const listarVersoes = async (id: string) =>
  (await bd.versoes.where('registroId').equals(id).toArray()).sort((a, b) => b.em - a.em)

export async function configurar(chave: string, valor: unknown): Promise<void> {
  await bd.config.put({ chave, valor })
  config = { ...config, [chave]: valor }
  avisar()
  canal?.postMessage('mudou')
}
