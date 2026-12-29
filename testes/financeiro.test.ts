import { describe, expect, test } from 'vitest'
import { contasDaViagem, fatura, faturaDaCompra, faturas, gastos, limiteDisponivel, parcelasDaCompra, resumo, saldoConta, saldoReserva, saldoTotal, totalReservado } from '../src/regras/financeiro'
import { colecao } from '../src/modelo'
import { validar } from '../src/regras/validacao'
import { montar, reg } from './ajuda'

const conta = reg('contas', 'c1', { nome: 'Nu', saldoInicial: 100_000, desde: '2026-01-01' })
const outra = reg('contas', 'c2', { nome: 'Inter', saldoInicial: 0, desde: '2026-01-01' })
const cartao = reg('cartoes', 'k1', { nome: 'Roxinho', limite: 500_000, fechamento: 20, vencimento: 27 })
const compra = (id: string, d: object) => reg('compras', id, { descricao: id, cartao: 'k1', parcelas: 1, categoria: 'Lazer', status: 'Confirmada', ...d })

describe('não duplicar despesas', () => {
  const b = montar(conta, outra, cartao,
    compra('jantar', { valor: 10_000, data: '2026-03-05' }),
    reg('pagamentos', 'p1', { cartao: 'k1', fatura: '2026-03', valor: 10_000, data: '2026-03-27', conta: 'c1' }))

  test('compra de R$ 100 paga na fatura conta como gasto uma única vez', () => {
    expect(resumo(b, ['2026-03']).gastos).toBe(10_000)
    expect(gastos(b)).toHaveLength(1)
  })
  test('o pagamento da fatura sai da conta', () => {
    expect(saldoConta(b, conta, '2026-03-26')).toBe(100_000)
    expect(saldoConta(b, conta, '2026-03-27')).toBe(90_000)
  })
  test('transferência entre contas próprias não é receita nem gasto', () => {
    const t = montar(conta, outra, reg('transferencias', 't', { de: 'c1', para: 'c2', valor: 30_000, data: '2026-03-01' }))
    expect(resumo(t, ['2026-03'])).toMatchObject({ entradas: 0, gastos: 0 })
    expect(saldoConta(t, conta, '2026-03-02')).toBe(70_000)
    expect(saldoConta(t, outra, '2026-03-02')).toBe(30_000)
    expect(saldoTotal(t, '2026-03-02')).toBe(100_000)
  })
  test('guardar em reserva não é gasto, e rendimento só aumenta a reserva', () => {
    const caixinha = reg('reservas', 'r', { nome: 'Viagem', saldoInicial: 5_000 })
    const mov = (id: string, tipo: string, valor: number) => reg('movimentos', id, { reserva: 'r', tipo, valor, data: '2026-03-02', conta: tipo === 'Rendimento' ? undefined : 'c1' })
    const r = montar(conta, caixinha, mov('a', 'Depósito', 20_000), mov('b', 'Retirada', 4_000), mov('c', 'Rendimento', 100))
    expect(saldoReserva(r, caixinha, '2026-03-02')).toBe(21_100)
    expect(totalReservado(r, '2026-03-01')).toBe(5_000)
    expect(saldoConta(r, conta, '2026-03-02')).toBe(84_000)
    expect(resumo(r, ['2026-03'])).toMatchObject({ gastos: 0, guardado: 16_000 })
  })
})

describe('faturas e parcelas', () => {
  test.each([
    ['antes do fechamento', '2026-03-19', 20, 27, '2026-03'],
    ['no dia do fechamento', '2026-03-20', 20, 27, '2026-04'],
    ['vencimento no mês seguinte', '2026-03-10', 25, 5, '2026-04'],
    ['depois de fechar, vencendo no mês seguinte', '2026-03-26', 25, 5, '2026-05'],
    ['virada de ano', '2026-12-28', 25, 5, '2027-02'],
    ['fechamento dia 31 em fevereiro', '2026-02-27', 31, 10, '2026-03'],
  ])('compra %s', (_n, dia, fecha, vence, esperado) => expect(faturaDaCompra(dia, fecha, vence)).toBe(esperado))

  test('parcelas somam exatamente o valor da compra', () => {
    const c = compra('tv', { valor: 10_000, parcelas: 3, data: '2026-11-05' })
    const ps = parcelasDaCompra(montar(cartao, c), c)
    expect(ps.map((p) => p.valor)).toEqual([3_334, 3_333, 3_333])
    expect(ps.map((p) => p.fatura)).toEqual(['2026-11', '2026-12', '2027-01'])
    expect(ps.map((p) => p.competencia)).toEqual(['2026-11', '2026-12', '2027-01'])
  })
  test('compra cancelada não conta e a primeira fatura pode ser escolhida', () => {
    const x = compra('x', { valor: 500, data: '2026-03-01', status: 'Cancelada' })
    const y = compra('y', { valor: 500, data: '2026-03-01', primeiraFatura: '2026-06' })
    expect(parcelasDaCompra(montar(cartao, x), x)).toEqual([])
    expect(parcelasDaCompra(montar(cartao, y), y)[0].fatura).toBe('2026-06')
  })
  test('situação da fatura muda com o tempo e com o pagamento', () => {
    const b = montar(conta, cartao, compra('a', { valor: 1_000, data: '2026-03-05' }))
    const em = (dia: string) => fatura(b, cartao, '2026-03', dia).situacao
    expect([em('2026-02-10'), em('2026-03-10'), em('2026-03-22'), em('2026-03-28')]).toEqual(['Futura', 'Aberta', 'Fechada', 'Vencida'])
    const parcial = montar(conta, cartao, ...b.compras, reg('pagamentos', 'p', { cartao: 'k1', fatura: '2026-03', valor: 400, data: '2026-03-27', conta: 'c1' }))
    expect(fatura(parcial, cartao, '2026-03', '2026-03-27')).toMatchObject({ total: 1_000, pago: 400, pendente: 600 })
    expect(fatura(b, cartao, '2026-09').situacao).toBe('Sem compras')
  })
  test('limite considera parcelas futuras e volta com o pagamento', () => {
    const b = montar(conta, cartao, compra('tv', { valor: 120_000, parcelas: 12, data: '2026-03-05' }),
      reg('pagamentos', 'p', { cartao: 'k1', fatura: '2026-03', valor: 10_000, data: '2026-03-27', conta: 'c1' }))
    expect(limiteDisponivel(b, cartao)).toBe(390_000)
    expect(faturas(b, '2026-03-28')).toHaveLength(12)
  })
})

test('conta a vencer aparece como pendente, sem mexer no saldo nem nos gastos', () => {
  const b = montar(conta, reg('despesas', 'd', { valor: 9_000, data: '2026-03-10', conta: 'c1', paga: false }))
  expect(resumo(b, ['2026-03'])).toMatchObject({ gastos: 0, aPagar: 9_000 })
  expect(saldoConta(b, conta, '2026-03-31')).toBe(100_000)
})
test('movimentos anteriores ao saldo inicial não alteram o saldo', () => {
  const b = montar(conta, reg('entradas', 'e', { valor: 5_000, data: '2025-12-31', conta: 'c1' }))
  expect(saldoConta(b, conta, '2026-01-05')).toBe(100_000)
})
test('viagem compara previsto e realizado lendo o Financeiro', () => {
  const v = reg('viagens', 'v', { orcamento: [{ categoria: 'Passeios', valor: 50_000 }] })
  const b = montar(v, cartao, reg('despesas', 'd', { valor: 20_000, data: '2026-03-10', paga: true, viagem: 'v', categoriaViagem: 'Passeios' }),
    compra('hotel', { valor: 80_000, parcelas: 4, data: '2026-03-01', viagem: 'v', categoriaViagem: 'Hospedagem' }))
  expect(contasDaViagem(b, v)).toEqual([{ categoria: 'Passeios', previsto: 50_000, realizado: 20_000 }, { categoria: 'Hospedagem', previsto: 0, realizado: 80_000 }])
})
test('boleto pago antes do vencimento sai do saldo no dia do pagamento', () => {
  const b = montar(conta, reg('despesas', 'd', { valor: 50_000, data: '2026-04-10', pagaEm: '2026-03-29', conta: 'c1', paga: true }))
  expect(saldoConta(b, conta, '2026-03-28')).toBe(100_000)
  expect(saldoConta(b, conta, '2026-03-29')).toBe(50_000)
  const antiga = montar(conta, reg('despesas', 'd', { valor: 50_000, data: '2025-12-20', pagaEm: '2026-01-03', conta: 'c1', paga: true }))
  expect(saldoConta(antiga, conta, '2026-01-03')).toBe(50_000)
})
test('pagamento sugere a fatura pendente mais antiga e recusa fatura vazia ou valor a mais', () => {
  const c5 = reg('cartoes', 'k1', { nome: 'X', limite: 1, fechamento: 25, vencimento: 5 })
  const b = montar(conta, c5, compra('a', { valor: 1_000, data: '2026-12-10' }))
  const pag = colecao('pagamentos')
  expect(pag.aoMudar!('cartao', { cartao: 'k1' }, b)).toEqual({ fatura: '2027-01', valor: 1_000 })
  const d = { cartao: 'k1', conta: 'c1', data: '2026-12-29', fatura: '2027-01', valor: 1_000 }
  expect(validar(pag, d, b)).toEqual({})
  expect(validar(pag, { ...d, fatura: '2026-12' }, b)).toHaveProperty('fatura')
  expect(validar(pag, { ...d, valor: 1_001 }, b)).toHaveProperty('valor')
  expect(validar(pag, d, montar(conta, c5, ...b.compras, reg('pagamentos', 'p', d)), 'p')).toEqual({})
})
