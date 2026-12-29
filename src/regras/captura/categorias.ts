import { listar, type Banco, type Registro } from '../../dados/tipos'
import { semAcento } from '../formato'
import type { TipoMovimento } from './tipos'

export const SEM_CATEGORIA = 'Sem categoria'

/** Palavras que entregam a categoria. A ordem importa: a primeira que servir vence. */
const PISTAS: [RegExp, string][] = [
  [/netflix|spotify|apple\.com|itunes|google|youtube|prime video|amazon prime|disney|hbo|\bmax\b|globoplay|icloud|openai|canva/, 'Assinaturas'],
  [/mercado ?livre|shopee|amazon|magalu|magazine|renner|riachuelo|shein|zara|\bc&a\b|americanas|aliexpress|\btemu\b|decathlon/, 'Compras'],
  [/ifood|\bifd\b|rappi|padaria|panific|mercado|mercearia|hortifruti|acougue|atacad|assai|carrefour|restaurante|lanch|pizz|burger|hamburg|mcdonald|subway|\bcafe|cafeteria|acai|sorvet|confeitaria|doceria|churrasc|sushi|bistro/, 'Alimentação'],
  [/uber|\b99\b|99 ?(app|pop|taxi|tecnologia)|\bposto\b|combustive|gasolina|estaciona|pedagio|sem parar|metro\b|onibus|rodoviaria|\btaxi\b/, 'Transporte'],
  [/farmac|drogari|droga\b|drogasil|\braia\b|pacheco|hospital|clinica|laborator|dentista|odonto|psicolog|academia|smart ?fit|gympass|wellhub|unimed/, 'Saúde'],
  [/cinema|cinemark|kinoplex|ingresso|sympla|teatro|\bshow\b|steam|playstation|\bbar\b|boteco/, 'Lazer'],
  [/faculdade|universidade|livraria|papelaria|xerox|copiadora|\boab\b|\bcurso/, 'Faculdade'],
  [/salao|sephora|boticario|natura|cabelei|manicure|estetica|barbearia|perfumaria/, 'Beleza'],
  [/hotel|pousada|airbnb|latam|\bgol\b|\bazul\b|booking|decolar|123milhas/, 'Viagens'],
  [/cemig|copasa|cesama|energia|energisa|\benel\b|saneamento|aluguel|condominio|internet|\bvivo\b|\bclaro\b|\btim\b/, 'Moradia'],
]
const PISTAS_ENTRADA: [RegExp, string][] = [[/salario|folha de pag/, 'Salário'], [/estagio|bolsa/, 'Estágio'], [/rendimento|juros/, 'Rendimento']]

/** Nome da loja sem número de filial, acento ou pontuação, para comparar uma compra com outra. */
export const chaveDaLoja = (nome: unknown): string => {
  const t = semAcento(String(nome ?? ''))
  return t.replace(/[^a-z]+/g, ' ').trim() || t.trim()
}

type Indice = Map<string, Registro>
const indices = new WeakMap<Banco, { gastos: Indice; entradas: Indice }>()
/** Último lançamento de cada loja. Montado uma vez por versão do banco: a conferência consulta a cada tecla. */
function indexar(b: Banco) {
  const pronto = indices.get(b)
  if (pronto) return pronto
  const montar = (...colecoes: string[]) => {
    const i: Indice = new Map()
    const validos = colecoes.flatMap((c) => listar(b, c)).filter((r) => r.dados.categoria && r.dados.categoria !== SEM_CATEGORIA)
    for (const r of [...validos].sort((x, y) => x.atualizadoEm - y.atualizadoEm)) {
      for (const nome of [r.dados.descricao, r.dados.loja]) if (chaveDaLoja(nome)) i.set(chaveDaLoja(nome), r)
    }
    return i
  }
  const novo = { gastos: montar('despesas', 'compras'), entradas: montar('entradas') }
  indices.set(b, novo)
  return novo
}

/** O que a pessoa fez da última vez com esta loja: o nome e a categoria que ela escolheu. */
export function lembrarLoja(b: Banco, tipo: TipoMovimento, loja: string): { descricao?: string; categoria?: string } {
  const ultimo = indexar(b)[tipo === 'entradas' ? 'entradas' : 'gastos'].get(chaveDaLoja(loja))
  return ultimo ? { descricao: ultimo.dados.descricao, categoria: ultimo.dados.categoria } : {}
}

export function sugerirCategoria(tipo: TipoMovimento, ...textos: string[]): string | undefined {
  const t = semAcento(textos.join(' '))
  return (tipo === 'entradas' ? PISTAS_ENTRADA : PISTAS).find(([r]) => r.test(t))?.[1]
}
