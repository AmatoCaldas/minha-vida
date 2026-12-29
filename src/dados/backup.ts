import { colecao, existeColecao } from '../modelo'
import { sanear } from '../regras/validacao'
import { bd } from './banco'
import { carregar } from './loja'
import type { Arquivo, Registro, Versao } from './tipos'

const FORMATO = 'minha-vida'
const VERSAO = 1

interface Pacote {
  formato: typeof FORMATO
  versao: number
  criadoEm: string
  registros: Registro[]
  versoes: Omit<Versao, 'chave'>[]
  config: { chave: string; valor: unknown }[]
  arquivos: (Omit<Arquivo, 'conteudo'> & { base64: string })[]
}

function paraBase64(b: ArrayBuffer): string {
  const bytes = new Uint8Array(b)
  let s = ''
  // Em blocos: passar o arquivo inteiro de uma vez estoura a pilha.
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const deBase64 = (t: string): ArrayBuffer => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)).buffer

/** Ids de arquivos citados dentro dos dados, em qualquer profundidade. */
function idsCitados(v: unknown, ids: Set<string>): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => idsCitados(x, ids))
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.id === 'string' && 'tamanho' in o) ids.add(o.id)
    Object.values(o).forEach((x) => idsCitados(x, ids))
  }
  return ids
}

export async function gerarBackup(): Promise<Blob> {
  const [registros, versoes, config] = await Promise.all([bd.registros.toArray(), bd.versoes.toArray(), bd.config.toArray()])
  const usados = idsCitados([registros.map((r) => r.dados), versoes.map((v) => v.dados)], new Set())
  const arquivos = await bd.arquivos.where('id').anyOf([...usados]).toArray()
  const pacote: Pacote = {
    formato: FORMATO, versao: VERSAO, criadoEm: new Date().toISOString(), registros,
    versoes: versoes.map(({ chave: _, ...v }) => v),
    config: config.filter((c) => c.chave !== 'ultimoBackup'),
    arquivos: arquivos.map(({ conteudo, ...a }) => ({ ...a, base64: paraBase64(conteudo) })),
  }
  return new Blob([JSON.stringify(pacote)], { type: 'application/json' })
}

/** Devolve o registro conferido campo a campo, ou null se não der para confiar nele. */
function conferir(r: unknown): Registro | null {
  const x = r as Registro
  if (!x || typeof x.id !== 'string' || typeof x.colecao !== 'string' || !existeColecao(x.colecao)) return null
  if (![x.atualizadoEm, x.criadoEm].every(Number.isFinite) || (x.excluidoEm !== undefined && !Number.isFinite(x.excluidoEm))) return null
  const dados = sanear(colecao(x.colecao), x.dados)
  return dados && {
    id: x.id, colecao: x.colecao, criadoEm: x.criadoEm, atualizadoEm: x.atualizadoEm, dados,
    ...(x.excluidoEm ? { excluidoEm: x.excluidoEm } : {}),
  }
}

const lista = (v: unknown, item: (x: any) => boolean) => Array.isArray(v) && v.every((x) => x && item(x))
const ehMapa = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Preferências aceitas num backup e o formato de cada uma. */
const CONFIG: Readonly<Record<string, (v: any) => boolean>> = {
  nome: (v) => typeof v === 'string',
  tema: (v) => ['sistema', 'claro', 'escuro'].includes(v),
  painel: (v) => lista(v, (x) => typeof x.id === 'string' && typeof x.visivel === 'boolean'),
  areasOcultas: (v) => lista(v, (x) => typeof x === 'string'),
  capturas: (v) => lista(v, (x) => typeof x === 'string'),
  destinos: (v) => ehMapa(v) && Object.values(v).every((x) => ehMapa(x) && [x.conta, x.cartao].every((id) => id === undefined || typeof id === 'string')),
  lembretes: (v) => !!v && typeof v === 'object' && lista(Object.values(v), (x) => typeof x.ativo === 'boolean' && Number.isFinite(x.dias)),
}

function lerArquivos(p: Pacote): Arquivo[] {
  return (Array.isArray(p.arquivos) ? p.arquivos : []).flatMap((a) => {
    if (typeof a?.id !== 'string' || typeof a.nome !== 'string' || typeof a.tipo !== 'string' || typeof a.base64 !== 'string') return []
    try {
      const { base64, ...resto } = a
      return [{ ...resto, conteudo: deBase64(base64) }]
    } catch {
      return [] // conteúdo corrompido: o registro entra, só este anexo fica de fora
    }
  })
}

export interface Importacao { novos: number; atualizados: number; mantidos: number; ignorados: number }

/**
 * Junta o backup ao que já existe: em conflito vale a edição mais recente.
 * Nada do aparelho é apagado, então serve também para trazer dados de outro aparelho.
 */
export async function importarBackup(texto: string): Promise<Importacao> {
  let p: Pacote
  try {
    p = JSON.parse(texto)
  } catch {
    throw new Error('Este arquivo não é um backup do Minha Vida.')
  }
  if (p?.formato !== FORMATO || !Array.isArray(p.registros)) throw new Error('Este arquivo não é um backup do Minha Vida.')
  if (p.versao > VERSAO) throw new Error('Este backup foi feito por uma versão mais nova do app. Atualize e tente de novo.')

  const validos = p.registros.map(conferir).filter((r): r is Registro => !!r)
  const conta: Importacao = { novos: 0, atualizados: 0, mantidos: 0, ignorados: p.registros.length - validos.length }
  const arquivos = lerArquivos(p)
  const colecaoDe = new Map(validos.map((r) => [r.id, r.colecao]))
  const versoes = (Array.isArray(p.versoes) ? p.versoes : []).flatMap((v) => {
    const c = colecaoDe.get(v?.registroId)
    const dados = c && Number.isFinite(v.em) ? sanear(colecao(c), v.dados) : null
    return dados ? [{ registroId: v.registroId, em: v.em, dados }] : []
  })
  const config = (Array.isArray(p.config) ? p.config : []).filter((c) => Object.hasOwn(CONFIG, c?.chave) && CONFIG[c.chave](c.valor))

  await bd.transaction('rw', bd.registros, bd.versoes, bd.arquivos, bd.config, async () => {
    const atuais = await bd.registros.bulkGet(validos.map((r) => r.id))
    const gravar = validos.filter((r, i) => {
      const atual = atuais[i]
      if (!atual) conta.novos++
      else if (momento(r) > momento(atual)) conta.atualizados++
      else {
        conta.mantidos++
        return false
      }
      return true
    })
    await bd.registros.bulkPut(gravar)
    await bd.arquivos.bulkPut(arquivos)
    const ids = [...new Set(versoes.map((v) => v.registroId))]
    const existentes = new Set((await bd.versoes.where('registroId').anyOf(ids).toArray()).map((v) => `${v.registroId}|${v.em}`))
    await bd.versoes.bulkAdd(versoes.filter((v) => !existentes.has(`${v.registroId}|${v.em}`)))
    const chaves = new Set((await bd.config.toArray()).map((c) => c.chave))
    await bd.config.bulkPut(config.filter((c) => !chaves.has(c.chave)))
    // Lançamentos já tratados em qualquer um dos aparelhos não devem voltar.
    const vindas = config.find((c) => c.chave === 'capturas')?.valor as string[] | undefined
    const daqui = (await bd.config.get('capturas'))?.valor as string[] | undefined
    if (vindas) await bd.config.put({ chave: 'capturas', valor: [...new Set([...vindas, ...(daqui ?? [])])] })
  })
  await carregar()
  return conta
}

/** Excluir também é uma mudança: conta para saber qual lado é o mais recente. */
const momento = (r: Registro): number => Math.max(r.atualizadoEm, r.excluidoEm ?? 0)
