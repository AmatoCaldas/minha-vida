import { achar, listar, type Banco, type Registro } from '../dados/tipos'
import { type Dia, type Mes, diaNoMes, diasNoMes, hoje, mesDe, somarMeses } from './datas'

/**
 * Regra central: cada gasto é contado UMA vez, no momento do consumo.
 *  - Compra no cartão vira gasto pelas parcelas: a 1ª no mês da compra, as demais nos meses seguintes.
 *  - Pagar a fatura tira dinheiro da conta, mas não cria gasto.
 *  - Transferências e depósitos em reservas também não são gasto nem receita.
 */

const soma = <T>(lista: readonly T[], f: (x: T) => number) => lista.reduce((s, x) => s + (f(x) || 0), 0)

export interface Parcela {
  compra: Registro
  numero: number
  total: number
  valor: number
  /** Mês em que a parcela conta como gasto. */
  competencia: Mes
  /** Mês de vencimento da fatura em que ela é cobrada. */
  fatura: Mes
}

/** Fatura (mês do vencimento) em que cai uma compra feita no dia informado. */
export function faturaDaCompra(dia: Dia, fechamento: number, vencimento: number): Mes {
  const mes = mesDe(dia)
  // Compra no próprio dia do fechamento já entra na fatura seguinte.
  const fecha = Number(dia.slice(8)) < Math.min(fechamento, diasNoMes(mes)) ? mes : somarMeses(mes, 1)
  return vencimento > fechamento ? fecha : somarMeses(fecha, 1)
}

export function parcelasDaCompra(b: Banco, compra: Registro): Parcela[] {
  const { valor, data, status, primeiraFatura } = compra.dados
  const cartao = achar(b, 'cartoes', compra.dados.cartao)
  if (status === 'Cancelada' || !valor || !data) return []
  const total = Math.max(1, compra.dados.parcelas || 1)
  const base = Math.floor(valor / total)
  const primeira = primeiraFatura || (cartao ? faturaDaCompra(data, cartao.dados.fechamento, cartao.dados.vencimento) : mesDe(data))
  return Array.from({ length: total }, (_, i) => ({
    compra, numero: i + 1, total,
    // Os centavos que sobram da divisão ficam na primeira parcela: a soma é sempre exata.
    valor: base + (i === 0 ? valor - base * total : 0),
    competencia: somarMeses(mesDe(data), i),
    fatura: somarMeses(primeira, i),
  }))
}

export const todasParcelas = (b: Banco): Parcela[] => listar(b, 'compras').flatMap((c) => parcelasDaCompra(b, c))

export interface Fatura {
  cartao: Registro
  mes: Mes
  fechaEm: Dia
  venceEm: Dia
  parcelas: Parcela[]
  total: number
  pago: number
  pendente: number
  situacao: 'Paga' | 'Vencida' | 'Fechada' | 'Aberta' | 'Futura' | 'Sem compras'
}

export function fatura(b: Banco, cartao: Registro, mes: Mes, ref: Dia = hoje(), parcelas = todasParcelas(b)): Fatura {
  const { fechamento, vencimento } = cartao.dados
  const daFatura = parcelas.filter((p) => p.compra.dados.cartao === cartao.id && p.fatura === mes)
  const total = soma(daFatura, (p) => p.valor)
  const pago = soma(
    listar(b, 'pagamentos').filter((p) => p.dados.cartao === cartao.id && p.dados.fatura === mes),
    (p) => p.dados.valor,
  )
  const mesFechamento = vencimento > fechamento ? mes : somarMeses(mes, -1)
  const fechaEm = diaNoMes(mesFechamento, fechamento)
  const venceEm = diaNoMes(mes, vencimento)
  const abreEm = diaNoMes(somarMeses(mesFechamento, -1), fechamento)
  const pendente = Math.max(0, total - pago)
  const situacao: Fatura['situacao'] =
    !total ? 'Sem compras'
    : !pendente ? 'Paga'
    : ref > venceEm ? 'Vencida'
    : ref >= fechaEm ? 'Fechada'
    : ref >= abreEm ? 'Aberta'
    : 'Futura'
  return { cartao, mes, fechaEm, venceEm, parcelas: daFatura, total, pago, pendente, situacao }
}

/** Faturas com compras, de todos os cartões, em ordem de vencimento. */
export function faturas(b: Banco, ref: Dia = hoje()): Fatura[] {
  const parcelas = todasParcelas(b)
  return listar(b, 'cartoes')
    .flatMap((c) => {
      const meses = new Set(parcelas.filter((p) => p.compra.dados.cartao === c.id).map((p) => p.fatura))
      return [...meses].map((m) => fatura(b, c, m, ref, parcelas))
    })
    .sort((x, y) => x.venceEm.localeCompare(y.venceEm))
}

export function limiteDisponivel(b: Banco, cartao: Registro): number {
  const usado = soma(todasParcelas(b).filter((p) => p.compra.dados.cartao === cartao.id), (p) => p.valor)
  const pago = soma(listar(b, 'pagamentos').filter((p) => p.dados.cartao === cartao.id), (p) => p.dados.valor)
  return cartao.dados.limite - Math.max(0, usado - pago)
}

export function saldoConta(b: Banco, conta: Registro, ate: Dia = hoje()): number {
  // Conta paga antes ou depois do vencimento sai do saldo no dia em que foi paga.
  const dia = (r: Registro): Dia => r.dados.pagaEm || r.dados.data
  const vale = (r: Registro) => dia(r) <= ate && dia(r) >= (conta.dados.desde || '0000')
  const total = (colecao: string, campo: string, filtro: (r: Registro) => boolean = () => true) =>
    soma(listar(b, colecao).filter((r) => r.dados[campo] === conta.id && vale(r) && filtro(r)), (r) => r.dados.valor)
  return (
    (conta.dados.saldoInicial || 0) +
    total('entradas', 'conta') -
    total('despesas', 'conta', (r) => !!r.dados.paga) -
    total('pagamentos', 'conta') +
    total('transferencias', 'para') -
    total('transferencias', 'de') +
    total('movimentos', 'conta', (r) => r.dados.tipo === 'Retirada') -
    total('movimentos', 'conta', (r) => r.dados.tipo === 'Depósito')
  )
}

export function saldoReserva(b: Banco, reserva: Registro, ate: Dia = hoje()): number {
  const movs = listar(b, 'movimentos').filter((m) => m.dados.reserva === reserva.id && m.dados.data <= ate)
  return (reserva.dados.saldoInicial || 0) + soma(movs, (m) => (m.dados.tipo === 'Retirada' ? -m.dados.valor : m.dados.valor))
}

export const saldoTotal = (b: Banco, ate?: Dia): number => soma(listar(b, 'contas'), (c) => saldoConta(b, c, ate))
export const totalReservado = (b: Banco, ate?: Dia): number => soma(listar(b, 'reservas'), (r) => saldoReserva(b, r, ate))

export interface Gasto {
  origem: Registro
  valor: number
  mes: Mes
  categoria: string
  cartao: boolean
}

/** Todos os gastos de consumo, cada um contado uma única vez. */
export function gastos(b: Banco): Gasto[] {
  const daConta = listar(b, 'despesas')
    .filter((d) => d.dados.paga)
    .map((d) => ({ origem: d, valor: d.dados.valor, mes: mesDe(d.dados.data), categoria: d.dados.categoria || 'Sem categoria', cartao: false }))
  const doCartao = todasParcelas(b).map((p) => ({
    origem: p.compra, valor: p.valor, mes: p.competencia, categoria: p.compra.dados.categoria || 'Sem categoria', cartao: true,
  }))
  return [...daConta, ...doCartao]
}

export interface ResumoFinanceiro {
  entradas: number
  gastos: number
  gastosCartao: number
  guardado: number
  /** Contas ainda não pagas com vencimento no período. */
  aPagar: number
  faturasPagas: number
  porCategoria: { nome: string; valor: number }[]
}

export function resumo(b: Banco, meses: readonly Mes[], todos: readonly Gasto[] = gastos(b)): ResumoFinanceiro {
  const no = new Set(meses)
  const doPeriodo = todos.filter((g) => no.has(g.mes))
  const registros = (c: string) => listar(b, c).filter((r) => r.dados.data && no.has(mesDe(r.dados.data)))
  const porCategoria = new Map<string, number>()
  for (const g of doPeriodo) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + g.valor)
  return {
    entradas: soma(registros('entradas'), (r) => r.dados.valor),
    gastos: soma(doPeriodo, (g) => g.valor),
    gastosCartao: soma(doPeriodo.filter((g) => g.cartao), (g) => g.valor),
    guardado: soma(registros('movimentos'), (m) => (m.dados.tipo === 'Depósito' ? m.dados.valor : m.dados.tipo === 'Retirada' ? -m.dados.valor : 0)),
    aPagar: soma(registros('despesas').filter((d) => !d.dados.paga), (d) => d.dados.valor),
    faturasPagas: soma(registros('pagamentos'), (p) => p.dados.valor),
    porCategoria: [...porCategoria].map(([nome, valor]) => ({ nome, valor })).sort((x, y) => y.valor - x.valor),
  }
}

export interface ContaDaViagem { categoria: string; previsto: number; realizado: number }

/** Previsto x realizado da viagem, lendo as próprias despesas do Financeiro. */
export function contasDaViagem(b: Banco, viagem: Registro): ContaDaViagem[] {
  const linhas = new Map<string, ContaDaViagem>()
  const linha = (c?: string) => {
    const categoria = c || 'Outros'
    if (!linhas.has(categoria)) linhas.set(categoria, { categoria, previsto: 0, realizado: 0 })
    return linhas.get(categoria)!
  }
  for (const o of viagem.dados.orcamento ?? []) linha(o.categoria).previsto += o.valor || 0
  for (const d of listar(b, 'despesas')) if (d.dados.viagem === viagem.id && d.dados.paga) linha(d.dados.categoriaViagem).realizado += d.dados.valor
  for (const c of listar(b, 'compras')) if (c.dados.viagem === viagem.id && c.dados.status !== 'Cancelada') linha(c.dados.categoriaViagem).realizado += c.dados.valor
  return [...linhas.values()]
}
