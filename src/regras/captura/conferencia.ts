import { achar, listar, type Banco, type Dados, type Registro } from '../../dados/tipos'
import { colecao } from '../../modelo'
import { diasEntre } from '../datas'
import { faturas, parcelasDaCompra } from '../financeiro'
import { semAcento } from '../formato'
import { validar } from '../validacao'
import { chaveDaLoja, lembrarLoja, SEM_CATEGORIA, sugerirCategoria } from './categorias'
import type { Movimento, TipoMovimento } from './tipos'

export interface Destino { conta?: string; cartao?: string }
export type Destinos = Readonly<Record<string, Destino>>

/** O que a pessoa mudou em um lançamento durante a conferência. */
export interface Escolha { tipo?: TipoMovimento; descricao?: string; categoria?: string; /** Não guardar agora. */ fora?: boolean; /** "É outra": não é repetição. */ outra?: boolean }

export interface Item {
  mov: Movimento
  tipo: TipoMovimento
  dados: Dados
  /** Conta a vencer que este pagamento quita. */
  baixa?: Registro
  /** O que já existe e parece ser a mesma coisa. */
  igual?: string
  /** Registro (ou parcela dele) que explica esta linha: fica reservado para ela nos próximos arquivos. */
  uso?: string
  /** Compra gravada à vista que o extrato mostrou ser parcelada. */
  corrige?: Registro
  /** Parcela seguinte de uma compra deste mesmo arquivo, que ainda vai ser guardada. */
  primeira?: string
  erro?: string
  marcado: boolean
}
export interface Conferencia { novos: Item[]; repetidos: Item[]; fora: Movimento[]; /** Já tratados em outra vez. */ vistos: number }
/** Lançamentos já tratados e, quando houve, o registro que cada um explicou. */
export type Vistos = ReadonlyMap<string, string>

const DIAS_PARA_BAIXA = 10
const DIAS_NO_EXTRATO = 3
const MINUTOS_ENTRE_APPS = 10

const nomeSimples = (x: unknown) => semAcento(String(x ?? '')).replace(/[^a-z0-9]/g, '')

/** Conta ou cartão de cada banco: o que foi escolhido antes, o único que existe ou o de mesmo nome. */
export function destinoDe(origem: string, salvos: Destinos, b: Banco): Destino {
  const escolher = (col: 'contas' | 'cartoes', id?: string) => {
    if (achar(b, col, id)) return id
    const ativos = listar(b, col).filter((r) => !r.dados.arquivada && !r.dados.arquivado)
    if (ativos.length === 1) return ativos[0].id
    const o = nomeSimples(origem)
    const parecidos = ativos.filter((r) => [r.dados.instituicao, r.dados.nome].map(nomeSimples).some((n) => n.length > 1 && (o.includes(n) || n.includes(o))))
    return parecidos.length === 1 ? parecidos[0].id : undefined
  }
  const salvo = Object.hasOwn(salvos, origem) ? salvos[origem] : {}
  return { conta: escolher('contas', salvo.conta), cartao: escolher('cartoes', salvo.cartao) }
}

/** Registros que podem ser o mesmo dinheiro, por tipo. */
const PARENTES: Record<TipoMovimento, [colecao: string, serve: (r: Registro) => boolean][]> = {
  compras: [['compras', (r) => r.dados.status !== 'Cancelada'], ['despesas', () => true]],
  despesas: [['despesas', () => true], ['compras', (r) => r.dados.status !== 'Cancelada'], ['pagamentos', () => true], ['transferencias', () => true], ['movimentos', (r) => r.dados.tipo === 'Depósito']],
  entradas: [['entradas', () => true], ['transferencias', () => true], ['movimentos', (r) => r.dados.tipo === 'Retirada']],
  pagamentos: [['pagamentos', () => true], ['despesas', () => true]],
}

interface Par { chave: string; registro: Registro; uso: string; distancia: number }

/** Compra gravada à vista, da mesma loja, cujo total é o desta parcela vezes o número delas. */
function ehAVistaDe(r: Registro, m: Movimento): boolean {
  const de = m.parcela!.de
  return (r.dados.parcelas || 1) === 1 && Math.abs(r.dados.valor - m.valor * de) <= de && [r.dados.loja, r.dados.descricao].some((x) => chaveDaLoja(x) === chaveDaLoja(m.descricao))
}

function paresPossiveis(b: Banco, m: Movimento, tipo: TipoMovimento): Par[] {
  const { parcela } = m
  if (parcela && parcela.n > 1) {
    return listar(b, 'compras').filter((r) => r.dados.parcelas === parcela.de || ehAVistaDe(r, m)).flatMap((r) => {
      // O aviso do banco nem sempre conta que foi parcelado: olha a compra como ela deveria estar.
      const p = parcelasDaCompra(b, { ...r, dados: { ...r.dados, parcelas: parcela.de } })[parcela.n - 1]
      const meses = p ? Math.min(...[p.competencia, r.dados.data.slice(0, 7)].map((x) => Math.abs(diasEntre(`${x}-01`, `${m.data.slice(0, 7)}-01`)))) : Infinity
      return p && Math.abs(p.valor - m.valor) <= parcela.de && meses <= 31 ? [{ chave: m.chave, registro: r, uso: `${r.id}#${parcela.n}`, distancia: meses }] : []
    })
  }
  const folga = parcela ? parcela.de : 0
  return PARENTES[tipo].flatMap(([col, serve]) => listar(b, col).filter(serve).flatMap((r): Par[] => {
    // Dois avisos do mesmo app são duas compras: a identidade deles já é exata.
    if (m.meio === 'notificacao' && r.dados.fonte === m.origem) return []
    if (typeof r.dados.valor !== 'number' || Math.abs(r.dados.valor - m.valor) > folga) return []
    const aVencer = col === 'despesas' && !r.dados.paga
    const distancia = Math.abs(diasEntre(r.dados.pagaEm || r.dados.data, m.data))
    const limite = aVencer ? DIAS_PARA_BAIXA : m.meio === 'extrato' ? DIAS_NO_EXTRATO : 1
    // Na dúvida entre uma paga no dia e outra a vencer, a do dia vem primeiro.
    return distancia <= limite ? [{ chave: m.chave, registro: r, uso: r.id, distancia: distancia + (aVencer ? 0.5 : 0) }] : []
  }))
}

/** Casa cada lançamento com no máximo um registro, começando pelas datas mais próximas. */
function casar(b: Banco, movs: { m: Movimento; tipo: TipoMovimento }[], todos: readonly Movimento[], vistos: Vistos): Map<string, Par> {
  // O registro que uma linha deste arquivo já explicou, agora ou em outra vez, pertence a ela.
  const usados = new Set(todos.flatMap((m) => vistos.get(m.chave) || []))
  const pares = movs.flatMap(({ m, tipo }) => paresPossiveis(b, m, tipo)).sort((x, y) => x.distancia - y.distancia)
  const achados = new Map<string, Par>()
  for (const p of pares) {
    if (achados.has(p.chave) || usados.has(p.uso)) continue
    achados.set(p.chave, p)
    usados.add(p.uso)
  }
  return achados
}

/** Parcelas 2, 3… cuja primeira está neste mesmo arquivo e ainda vai virar a compra inteira. */
function seguintes(movs: readonly Movimento[], novas: ReadonlySet<string>): Map<string, string> {
  const primeiras = movs.filter((m) => m.parcela?.n === 1 && novas.has(m.chave))
  const usadas = new Set<string>()
  const achadas = new Map<string, string>()
  for (const m of movs) {
    const { parcela } = m
    if (!parcela || parcela.n === 1 || !novas.has(m.chave)) continue
    const p = primeiras.find((x) => x.parcela!.de === parcela.de && Math.abs(x.valor - m.valor * parcela.de) <= parcela.de && chaveDaLoja(x.descricao) === chaveDaLoja(m.descricao) &&
      diasEntre(x.data, m.data) >= 0 && diasEntre(x.data, m.data) <= parcela.n * 31 && !usadas.has(`${x.chave}#${parcela.n}`))
    if (p) { usadas.add(`${p.chave}#${parcela.n}`); achadas.set(m.chave, p.chave) }
  }
  return achadas
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
/** Banco e Carteira avisam da mesma compra: o segundo aviso é repetição do primeiro. */
function gemeos(movs: readonly Movimento[]): Set<string> {
  const usados = new Set<string>()
  const repetidos = new Set<string>()
  const comHora = movs.filter((m) => m.meio === 'notificacao' && m.tipo && m.hora)
  comHora.forEach((m, i) => {
    const par = comHora.slice(0, i).find((x) => !usados.has(x.chave) && !repetidos.has(x.chave) && x.origem !== m.origem && x.valor === m.valor && x.data === m.data &&
      (x.tipo === 'entradas') === (m.tipo === 'entradas') && Math.abs(minutos(x.hora!) - minutos(m.hora!)) <= MINUTOS_ENTRE_APPS)
    if (par) { usados.add(par.chave); repetidos.add(m.chave) }
  })
  return repetidos
}

function montarDados(b: Banco, m: Movimento, tipo: TipoMovimento, e: Escolha, destino: Destino, baixa?: Registro): Dados {
  const marca = { captura: m.chave, fonte: m.origem }
  if (baixa) return { ...baixa.dados, paga: true, pagaEm: m.data, ...marca }
  if (tipo === 'pagamentos') {
    const aberta = faturas(b).find((f) => f.cartao.id === destino.cartao && f.pendente > 0)
    return semVazios({ cartao: destino.cartao, fatura: aberta?.mes, valor: m.valor, data: m.data, conta: destino.conta, ...marca })
  }
  const lembrado = lembrarLoja(b, tipo, m.descricao)
  const categoria = e.categoria ?? lembrado.categoria ?? sugerirCategoria(tipo, m.descricao, m.texto)
  const comum = { descricao: e.descricao ?? lembrado.descricao ?? (m.descricao || 'Sem descrição'), valor: m.valor, data: m.data, loja: m.descricao, ...marca }
  if (tipo === 'entradas') return semVazios({ ...comum, categoria, conta: destino.conta })
  if (tipo === 'compras') return semVazios({ ...comum, categoria: categoria ?? SEM_CATEGORIA, cartao: destino.cartao, parcelas: m.parcelas, status: 'Confirmada' })
  return semVazios({ ...comum, categoria: categoria ?? SEM_CATEGORIA, conta: destino.conta, paga: true, forma: m.forma ?? 'Débito' })
}
const semVazios = (d: Dados): Dados => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined && v !== ''))

function explicar(erros: Record<string, string>): string | undefined {
  if (erros.cartao) return 'Falta escolher o cartão.'
  if (erros.conta) return 'Falta escolher a conta.'
  if (erros.fatura) return 'Não há fatura em aberto com compras neste cartão.'
  return Object.values(erros)[0]
}

/** Transforma o que foi lido em uma lista pronta para a pessoa só confirmar. */
export function conferir(b: Banco, movs: readonly Movimento[], escolhas: Readonly<Record<string, Escolha>>, destinos: Destinos, vistos: Vistos): Conferencia {
  const pendentes = movs.filter((m) => !vistos.has(m.chave))
  const comTipo = pendentes.flatMap((m) => { const tipo = escolhas[m.chave]?.tipo ?? m.tipo; return tipo ? [{ m, tipo }] : [] })
  const casados = casar(b, comTipo.filter(({ m }) => !escolhas[m.chave]?.outra), movs, vistos)
  const daPrimeira = seguintes(pendentes, new Set(comTipo.filter(({ m, tipo }) => tipo === 'compras' && !casados.has(m.chave)).map(({ m }) => m.chave)))
  const duplos = gemeos(movs)
  const itens = comTipo.map(({ m, tipo }): Item => {
    const e = escolhas[m.chave] ?? {}
    const casado = casados.get(m.chave)
    const par = casado?.registro
    const baixa = par?.colecao === 'despesas' && !par.dados.paga ? par : undefined
    const destino = destinoDe(m.origem, destinos, b)
    const dados = montarDados(b, m, tipo, e, destino, baixa)
    const alvo = baixa ? 'despesas' : tipo
    const erro = explicar(validar(colecao(alvo), dados, b, baixa?.id))
    const def = par && colecao(par.colecao)
    const corrige = par?.colecao === 'compras' && m.parcela && par.dados.parcelas !== m.parcela.de ? par : undefined
    const primeira = e.outra ? undefined : daPrimeira.get(m.chave)
    const igual = e.outra ? undefined
      : par && !baixa ? `${def!.nome}: ${def!.titulo(par.dados, b)}${corrige ? ` (passa a ${m.parcela!.de}x)` : tipo === 'compras' && par.colecao === 'despesas' ? ' (está na conta, não no cartão)' : ''}`
      : primeira ? 'Parcela de uma compra desta mesma lista'
      : m.repetido ? 'Mesmo aviso, recebido duas vezes'
      : duplos.has(m.chave) ? 'Outro app avisou desta mesma compra' : undefined
    return { mov: m, tipo: alvo, dados, erro, marcado: !e.fora && !erro && !igual, ...(baixa ? { baixa } : {}), ...(igual ? { igual, uso: casado?.uso, corrige, primeira } : {}) }
  })
  const quando = (m: Movimento) => `${m.data} ${m.hora ?? ''}`
  const recentes = (x: Item, y: Item) => quando(y.mov).localeCompare(quando(x.mov))
  return {
    novos: itens.filter((i) => !i.igual).sort(recentes),
    repetidos: itens.filter((i) => i.igual).sort(recentes),
    fora: pendentes.filter((m) => !(escolhas[m.chave]?.tipo ?? m.tipo)),
    vistos: movs.length - pendentes.length,
  }
}
