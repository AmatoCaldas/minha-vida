import type { Banco, Dados } from '../dados/tipos'
import type { Campo, Colecao } from '../modelo'
import { ehDia } from './datas'
import { dinheiro, numero } from './formato'

const vazio = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
const visivel = (c: Campo, d: Dados) => !c.visivel || c.visivel(d)

export function dadosIniciais(col: Colecao, iniciais: Dados = {}): Dados {
  const padroes = col.campos
    .filter((c) => c.padrao !== undefined)
    .map((c) => [c.id, typeof c.padrao === 'function' ? c.padrao() : c.padrao])
  return { ...Object.fromEntries(padroes), ...iniciais }
}

const ehObjeto = (v: unknown): v is Dados => !!v && typeof v === 'object' && !Array.isArray(v)
const ehArquivo = (v: unknown) => ehObjeto(v) && typeof v.id === 'string' && typeof v.nome === 'string' && typeof v.tipo === 'string'

/** O formato bate com o tipo do campo? Só um backup adulterado chega aqui com formato errado. */
function formatoCerto(c: Campo, v: unknown): boolean {
  switch (c.tipo) {
    case 'numero': case 'dinheiro': return true // conferido adiante, com mensagem própria
    case 'sim': return typeof v === 'boolean'
    case 'nota': return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5
    case 'imagem': return ehArquivo(v)
    case 'arquivos': return Array.isArray(v) && v.every(ehArquivo)
    case 'refs': return Array.isArray(v) && v.every((x) => typeof x === 'string')
    case 'lista': return Array.isArray(v) && v.every((x) => ehObjeto(x) && typeof x.texto === 'string')
    case 'itens': return Array.isArray(v) && v.every(ehObjeto)
    default: return typeof v === 'string'
  }
}

function erroDoCampo(c: Campo, v: unknown): string | null {
  if (vazio(v)) return c.obrigatorio ? 'Preencha este campo.' : null
  if (!formatoCerto(c, v)) return 'Formato inválido.'
  if (c.tipo === 'numero' || c.tipo === 'dinheiro') {
    if (typeof v !== 'number' || !Number.isFinite(v)) return 'Digite um número.'
    const mostrar = c.tipo === 'dinheiro' ? dinheiro : numero
    if (c.min !== undefined && v < c.min) return `O mínimo é ${mostrar(c.min)}.`
    if (c.max !== undefined && v > c.max) return `O máximo é ${mostrar(c.max)}.`
  }
  if (c.tipo === 'data' && !ehDia(v)) return 'Data inválida.'
  if (c.tipo === 'mes' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v))) return 'Mês inválido.'
  if (c.tipo === 'hora' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v))) return 'Horário inválido.'
  // Só http(s): impede que um backup adulterado traga um link que execute código.
  if (c.tipo === 'link' && !/^https?:\/\/\S+$/i.test(String(v))) return 'O link precisa começar com https://'
  if (c.tipo === 'itens') {
    for (const [i, item] of (v as Dados[]).entries()) {
      for (const s of c.subcampos ?? []) {
        const erro = erroDoCampo(s, item[s.id])
        if (erro) return `Item ${i + 1}, ${s.rotulo.toLowerCase()}: ${erro}`
      }
    }
  }
  return null
}

export function validar(col: Colecao, d: Dados, b: Banco, id?: string): Record<string, string> {
  const erros: Record<string, string> = {}
  for (const c of col.campos) {
    if (!visivel(c, d)) continue
    const erro = erroDoCampo(c, d[c.id])
    if (erro) erros[c.id] = erro
  }
  return { ...(col.validar?.(d, b, id) ?? {}), ...erros }
}

/**
 * Confere dados vindos de fora (backup). Campo opcional estragado é descartado;
 * se faltar algo obrigatório, devolve null e o registro inteiro é recusado.
 */
export function sanear(col: Colecao, bruto: unknown): Dados | null {
  if (!ehObjeto(bruto)) return null
  const d: Dados = { ...bruto }
  for (const c of col.campos) if (erroDoCampo({ ...c, obrigatorio: false }, d[c.id])) delete d[c.id]
  for (const k of ['captura', 'fonte', 'loja']) if (k in d && typeof d[k] !== 'string') delete d[k]
  if ('concluidos' in d && !(Array.isArray(d.concluidos) && d.concluidos.every(ehDia))) delete d.concluidos
  return col.campos.some((c) => c.obrigatorio && visivel(c, d) && vazio(d[c.id])) ? null : d
}
