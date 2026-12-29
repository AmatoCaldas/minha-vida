import type { Item, Vistos } from '../regras/captura/conferencia'
import { colecao } from '../modelo'
import { faturas } from '../regras/financeiro'
import { validar } from '../regras/validacao'
import { bd } from './banco'
import { carregar, configurar, obterBanco, obterConfig, salvarVarios } from './loja'
import type { Registro } from './tipos'

/** Quantas identidades lembrar. Cada uma ocupa uns 12 caracteres. */
const MAXIMO = 8000

const guardadas = (): string[] => (obterConfig().capturas as string[] | undefined) ?? []
/** Cada linha é "chave" ou "chave>registro que ela explicou". */
const chaveDe = (linha: string) => linha.split('>')[0]

/** Tudo que já foi tratado: guardado, descartado ou mandado para a lixeira. */
export function vistosAteAgora(): Vistos {
  const nosRegistros = Object.values(obterBanco()).flatMap((l) => l.flatMap((r) => (r.dados.captura ? [[r.dados.captura as string, r.id] as const] : [])))
  return new Map([...guardadas().map((l) => [chaveDe(l), l.split('>')[1] ?? ''] as const), ...nosRegistros])
}

export interface Vista { chave: string; uso?: string }
export async function marcarVistas(vistas: readonly Vista[]): Promise<void> {
  if (!vistas.length) return
  const novas = new Set(vistas.map((v) => v.chave))
  await configurar('capturas', [...guardadas().filter((l) => !novas.has(chaveDe(l))), ...vistas.map((v) => (v.uso ? `${v.chave}>${v.uso}` : v.chave))].slice(-MAXIMO))
}

export interface Guardados { quantos: number; faltaram: number; desfazer: () => Promise<void> }

/** Guarda os itens confirmados de uma vez. `repetidos` já existiam; `avisos` não tinham o que guardar. */
export async function guardarCaptura(itens: readonly Item[], repetidos: readonly Item[] = [], avisos: readonly string[] = []): Promise<Guardados> {
  const comuns = itens.filter((i) => i.tipo !== 'pagamentos')
  // A mesma compra pode aparecer em duas parcelas do arquivo: corrige uma vez só.
  const correcoes = [...new Map(repetidos.flatMap((i) => (i.corrige ? [[i.corrige.id, i] as const] : []))).values()]
  const originais = [...comuns.flatMap((i) => (i.baixa ? [i.baixa] : [])), ...correcoes.map((i) => i.corrige!)]
  const gravados = await salvarVarios([
    ...comuns.map((i) => ({ colecao: i.tipo, dados: i.dados, id: i.baixa?.id })),
    ...correcoes.map((i) => ({ colecao: 'compras', dados: { ...i.corrige!.dados, parcelas: i.mov.parcela!.de }, id: i.corrige!.id })),
  ])
  const feitos = gravados.slice(0, comuns.length)
  // Pagamentos vêm depois, um a um: cada um precisa ver as compras e os pagamentos anteriores.
  const pagos: Registro[] = []
  for (const i of itens.filter((x) => x.tipo === 'pagamentos')) {
    const b = obterBanco()
    const aberta = faturas(b).find((f) => f.cartao.id === i.dados.cartao && f.pendente > 0)
    const dados = { ...i.dados, fatura: aberta?.mes }
    if (Object.keys(validar(colecao('pagamentos'), dados, b)).length) continue
    pagos.push(...(await salvarVarios([{ colecao: 'pagamentos', dados }])))
  }
  const chaves = [...feitos, ...pagos].map((r) => r.dados.captura as string)
  // Parcela seguinte só está resolvida se a primeira, que leva a compra inteira, foi guardada.
  const vistas: Vista[] = [
    ...[...feitos, ...pagos].map((r) => ({ chave: r.dados.captura as string, uso: r.id })),
    ...repetidos.filter((i) => !i.primeira || chaves.includes(i.primeira)).map((i) => ({ chave: i.mov.chave, uso: i.uso })),
    ...avisos.map((chave) => ({ chave })),
  ]
  await marcarVistas(vistas)
  const desfazer = async () => {
    const criados = [...feitos, ...pagos].map((r) => r.id).filter((id) => !originais.some((o) => o.id === id))
    const sai = new Set(vistas.map((v) => v.chave))
    await bd.transaction('rw', bd.registros, bd.config, async () => {
      await bd.registros.bulkDelete(criados)
      await bd.registros.bulkPut(originais)
      const atuais = ((await bd.config.get('capturas'))?.valor as string[] | undefined) ?? []
      await bd.config.put({ chave: 'capturas', valor: atuais.filter((l) => !sai.has(chaveDe(l))) })
    })
    await carregar()
  }
  return { quantos: chaves.length, faltaram: itens.length - chaves.length, desfazer }
}
