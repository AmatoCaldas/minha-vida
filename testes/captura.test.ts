import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { guardarCaptura, marcarVistas, vistosAteAgora } from '../src/dados/captura'
import { gerarBackup, importarBackup } from '../src/dados/backup'
import { bd } from '../src/dados/banco'
import { carregar, excluir, obterBanco, obterConfig, salvar } from '../src/dados/loja'
import type { Banco } from '../src/dados/tipos'
import { lembrarLoja, sugerirCategoria } from '../src/regras/captura/categorias'
import { conferir, destinoDe, type Escolha } from '../src/regras/captura/conferencia'
import { decodificar, interpretarExtrato, lerCsv, lerExtrato } from '../src/regras/captura/extrato'
import { lerMomento, lerNotificacoes } from '../src/regras/captura/notificacoes'
import { arrumarNome, type Movimento } from '../src/regras/captura/tipos'
import { montar, reg } from './ajuda'

const HOJE = '2026-12-29'
const linha = (texto: string, app = 'Nubank', titulo = '', quando = '2026-12-29T14:03:00-03:00') => `@@ ${quando} | ${app} | ${titulo} | ${texto}\n`
const ler = (texto: string, app?: string, titulo?: string, quando?: string) => lerNotificacoes(linha(texto, app, titulo, quando), HOJE)[0]

describe('texto das notificações', () => {
  test.each([
    ['Compra de R$ 45,90 APROVADA em PADARIA DO ZE para o cartão com final 1234.', 'compras', 4590, 'Padaria do Ze', 1],
    ['Compra de R$ 1.299,00 em 3x APROVADA em MERCADOLIVRE*LOJA para o cartão com final 1234.', 'compras', 129900, 'Mercadolivre*loja', 3],
    ['Compra em 3x de R$ 100,00 aprovada em Loja Azul', 'compras', 30000, 'Loja Azul', 3],
    ['Compra aprovada no seu cartão final 1234 - POSTO SHELL valor R$ 150,00 em 29/12, às 14h03.', 'compras', 15000, 'Posto Shell', 1],
    ['BRADESCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 1234 EM 28/12/2026 14:03. VALOR DE R$ 89,90 DROGARIA SAO JOAO.', 'compras', 8990, 'Drogaria Sao Joao', 1],
    ['Compra no cartão final 1234, de R$ 32,50, em 29/12/26, às 14:03, em 99 TECNOLOGIA, aprovada.', 'compras', 3250, '99 Tecnologia', 1],
    ['Compra no débito aprovada: R$ 12,00 em Café Central.', 'despesas', 1200, 'Café Central', 1],
    ['Você fez um Pix de R$ 20,00 para João da Silva.', 'despesas', 2000, 'João da Silva', 1],
    ['Pagamento de R$ 99,90 para VIVO realizado com sucesso', 'despesas', 9990, 'Vivo', 1],
    ['Você recebeu uma transferência de R$ 1.500,00 de MARIA SOUZA.', 'entradas', 150000, 'Maria Souza', 1],
    ['Pix recebido de Carlos Lima no valor de R$ 35,00', 'entradas', 3500, 'Carlos Lima', 1],
    ['Ana te enviou um Pix de R$ 50,00', 'entradas', 5000, 'Ana', 1],
    ['Recebemos o pagamento da sua fatura no valor de R$ 800,00', 'pagamentos', 80000, '', 1],
    ['Pagamento recebido! Recebemos seu pagamento de R$ 800,00.', 'pagamentos', 80000, '', 1],
    ['Pagamento recebido de Carlos Lima no valor de R$ 35,00', 'entradas', 3500, 'Carlos Lima', 1],
    ['Compra aprovada em 3 parcelas de R$ 100,00 em Loja Azul', 'compras', 30000, 'Loja Azul', 3],
    ['Compra aprovada em 3 vezes de R$ 100,00 em Loja Azul', 'compras', 30000, 'Loja Azul', 3],
    ['Você pagou R$ 30,00 em IFOOD com o cartão de crédito', 'compras', 3000, 'Ifood', 1],
    ['Pagamento de R$ 30,00 aprovado no cartão de crédito em IFOOD', 'compras', 3000, 'Ifood', 1],
    ['Compra de R$ 30,00 APROVADA em OFERTA CERTA', 'compras', 3000, 'Oferta Certa', 1],
  ])('%s', (texto, tipo, valor, descricao, parcelas) => {
    expect(ler(texto)).toMatchObject({ tipo, valor, descricao, parcelas })
  })
  test.each([
    ['Compra de R$ 45,90 NEGADA em PADARIA', 'concluída'], ['Compra de R$ 45,90 em PADARIA foi estornada', 'Estorno'],
    ['Seu código é 123456', 'Sem valor'], ['Compra de US$ 10,00 aprovada em STEAM', 'outra moeda'],
    ['Sua fatura fechou em R$ 900,00 e vence em 05/01', 'fatura'], ['Pix agendado de R$ 50,00 para João', 'Agendado'],
    ['Saque de R$ 100,00 realizado', 'Saque'], ['Você guardou R$ 100,00 na caixinha', 'Reservas'],
    ['Peça já até R$ 5.000,00 de empréstimo', 'propaganda'], ['Temos R$ 10.000,00 de empréstimo liberado para você', 'propaganda'],
    ['Separamos um crédito de R$ 5.000,00 para você. Toque e contrate.', 'propaganda'], ['Você recebeu um convite: ganhe R$ 20,00', 'propaganda'],
    ['Faça sua compra no crédito e ganhe R$ 20,00', 'propaganda'], ['Pagamento recebido no valor de R$ 50,00', 'você escolhe'],
  ])('fica de fora: %s', (texto, motivo) => {
    const m = ler(texto)
    expect(m.tipo).toBeNull()
    expect(m.motivo).toContain(motivo)
  })
  test('ignora limite e saldo ao procurar o valor', () => {
    expect(ler('Compra aprovada. Limite disponível: R$ 3.000,00. Valor R$ 45,00 em Mercado Bom').valor).toBe(4500)
  })
  test('linha montada pela automação de Transação do Apple Pay', () => {
    expect(ler('Compra aprovada de R$ 18,50', 'Carteira', 'PADARIA CENTRAL', '29/12/2026 08:10')).toMatchObject({ tipo: 'compras', descricao: 'Padaria Central', valor: 1850, data: '2026-12-29' })
  })
  test('na Carteira, o título é a loja', () => {
    expect(ler('R$ 18,00', 'Carteira', 'STARBUCKS')).toMatchObject({ tipo: 'compras', descricao: 'Starbucks', valor: 1800 })
  })
  test('a data do texto vale mais que a do aviso, inclusive na virada do ano', () => {
    const [m] = lerNotificacoes(linha('Compra de R$ 10,00 em 31/12 aprovada em Bar', 'X', '', '2027-01-01T00:10'), '2027-01-01')
    expect(m.data).toBe('2026-12-31')
  })
  test('lê datas nos formatos que o Atalhos pode gravar', () => {
    expect(['2026-12-29T14:03:00-03:00', '29/12/2026 14:03', '29 de dez. de 2026 às 14:03', '29 de dezembro de 2026 14:03'].map(lerMomento)).toEqual(Array(4).fill({ data: HOJE, hora: '14:03' }))
    expect(['', '31/02/2026', '10 de xyz de 2026'].map(lerMomento)).toEqual([null, null, null])
  })
  test('aceita quebra de linha e barra no texto, linha repetida e texto colado sem a marca', () => {
    const [a] = lerNotificacoes('@@ 29/12/2026 14:03 | Banco | Compra aprovada | R$ 9,90 | crédito\nem Loja Um', HOJE)
    expect(a).toMatchObject({ valor: 990, tipo: 'compras', descricao: 'Loja Um' })
    const dois = lerNotificacoes(linha('Compra de R$ 5,00 aprovada em Bar').repeat(2), HOJE)
    expect(new Set(dois.map((m) => m.chave)).size).toBe(2)
    expect(dois.map((m) => !!m.repetido)).toEqual([false, true])
    expect(lerNotificacoes('Você fez um Pix de R$ 7,00 para Lia\n\nCompra de R$ 8,00 aprovada em Bar', HOJE).map((m) => [m.valor, m.data, m.dataIncerta])).toEqual([[700, HOJE, true], [800, HOJE, true]])
  })
  test('reler o arquivo depois de crescer mantém a identidade de cada aviso', () => {
    const antes = lerNotificacoes(linha('Compra de R$ 5,00 aprovada em Bar'), HOJE)
    const depois = lerNotificacoes(linha('Compra de R$ 5,00 aprovada em Bar') + linha('Compra de R$ 6,00 aprovada em Bar'), '2027-02-01')
    expect(depois[0].chave).toBe(antes[0].chave)
  })
  test('nomes', () => {
    expect(['PAG*PADARIA', 'iFood', 'CASA DE CARNES'].map(arrumarNome)).toEqual(['Padaria', 'iFood', 'Casa de Carnes'])
  })
})

const OFX_CONTA = `OFXHEADER:100
<OFX><SIGNONMSGSRSV1><FI><ORG>BANCO XYZ</ORG></FI></SIGNONMSGSRSV1><BANKMSGSRSV1><ACCTID>12345-6
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261220100000[-3:BRT]<TRNAMT>-45.90<FITID>a1<MEMO>Compra no débito - PADARIA DO ZE
</STMTTRN><STMTTRN><DTPOSTED>20261221<TRNAMT>1500,00<FITID>a2<MEMO>Transferência Recebida - MARIA &amp; CIA - 123 - BANCO</STMTTRN>
<STMTTRN><DTPOSTED>20261222<TRNAMT>-200.00<FITID>a3<MEMO>Aplicação RDB</STMTTRN>
<STMTTRN><DTPOSTED>20261223<TRNAMT>-800.00<FITID>a4<MEMO>Pagamento de fatura</STMTTRN></OFX>`

describe('extratos', () => {
  test('OFX de conta', () => {
    const e = lerExtrato(OFX_CONTA)!
    expect(e).toMatchObject({ cartao: false, banco: 'Banco Xyz' })
    expect(interpretarExtrato(e, false).map((m) => [m.tipo, m.valor, m.data, m.descricao])).toEqual([
      ['despesas', 4590, '2026-12-20', 'Padaria do Ze'], ['entradas', 150000, '2026-12-21', 'Maria & Cia'],
      [null, 20000, '2026-12-22', 'Aplicação RDB'], ['pagamentos', 80000, '2026-12-23', 'Pagamento de fatura'],
    ])
  })
  test('CSV de cartão com compra positiva, parcela, pagamento e estorno', () => {
    const e = lerExtrato('date,title,amount\n2026-12-01,"Loja, Boa - Parcela 1/3",100.00\n2026-12-02,Uber,20.00\n2026-12-03,Loja Velha 4/10,50.00\n2026-12-04,Pagamento recebido,-300.00\n')!
    expect(e.cartao).toBe(true)
    expect(interpretarExtrato(e, true).map((m) => [m.tipo, m.valor, m.parcelas, m.descricao])).toEqual([
      ['compras', 30000, 3, 'Loja, Boa'], ['compras', 2000, 1, 'Uber'], ['compras', 5000, 1, 'Loja Velha'], ['pagamentos', 30000, 1, 'Pagamento recebido'],
    ])
  })
  test('CSV com cabeçalho no meio, crédito e débito separados e linha de saldo', () => {
    const e = lerExtrato('Extrato de conta;;;\nPeríodo: dezembro;;;\nData;Histórico;Crédito (R$);Débito (R$)\n01/12/2026;SALDO ANTERIOR;100,00;\n02/12/2026;PIX ENVIADO JOAO;;-1.234,56\n03/12/26;SALARIO;2.000,00;\nTotal;;2.000,00;1.234,56\n')!
    expect(interpretarExtrato(e, false).map((m) => [m.tipo, m.valor, m.forma])).toEqual([['despesas', 123456, 'Pix'], ['entradas', 200000, undefined]])
  })
  test.each([
    ['OFX com uma compra e um pagamento', '<OFX><CREDITCARDMSGSRSV1><STMTTRN><DTPOSTED>20261201<TRNAMT>-50.00<MEMO>Uber\n<STMTTRN><DTPOSTED>20261202<TRNAMT>800.00<MEMO>Pagamento recebido\n'],
    ['CSV com uma compra e dois créditos', 'date,title,amount\n2026-12-01,Uber,50.00\n2026-12-02,Pagamento recebido,-800.00\n'],
  ])('descobre o sinal da compra: %s', (_, t) => {
    expect(interpretarExtrato(lerExtrato(t)!, true).map((m) => [m.tipo, m.valor])).toEqual([['compras', 5000], ['pagamentos', 80000]])
  })
  test('lê débito no fim do valor e mostra a linha que não entendeu', () => {
    const e = lerExtrato('Data;Descrição;Valor\n01/12/2026;A;45,90 D\n02/12/2026;B;45,90-\n03/12/2026;C;(10,00)\n04/12/2026;D;20,00 C\n05/12/2026;E;quarenta\n')!
    expect(e.linhas.map((l) => l.valor)).toEqual([-4590, -4590, -1000, 2000])
    expect(e.ilegiveis).toEqual(['05/12/2026 · E · quarenta'])
  })
  test('aspas, separadores, acentos antigos e arquivo que não é extrato', () => {
    expect(lerCsv('a;"b ""x""; c"\r\n1;2\n')).toEqual([['a', 'b "x"; c'], ['1', '2']])
    expect(decodificar(Uint8Array.from([0x43, 0xe9]).buffer)).toBe('Cé')
    expect(decodificar(new TextEncoder().encode('Cé').buffer as ArrayBuffer)).toBe('Cé')
    expect(lerExtrato('uma carta qualquer')).toBeNull()
  })
})

const conta = reg('contas', 'c1', { nome: 'Nubank', saldoInicial: 0, desde: '2026-01-01' })
const cartao = reg('cartoes', 'k1', { nome: 'Roxinho', instituicao: 'Nubank', limite: 100000, fechamento: 25, vencimento: 5 })
const ver = (b: Banco, movs: Movimento[], escolhas: Record<string, Escolha> = {}, vistos: [string, string][] = []) => conferir(b, movs, escolhas, {}, new Map(vistos))
const pix = (valor: string, quando: string, para = 'Lia') => linha(`Você fez um Pix de R$ ${valor} para ${para}`, 'Nubank', '', quando)

describe('conferência', () => {
  test('monta o lançamento pronto, com conta, categoria e forma', () => {
    const c = ver(montar(conta, cartao), lerNotificacoes(linha('Compra de R$ 30,00 APROVADA em IFOOD') + pix('20,00', '2026-12-29T10:00')))
    expect(c.novos.map((i) => i.dados)).toMatchObject([
      { descricao: 'Ifood', valor: 3000, categoria: 'Alimentação', cartao: 'k1', parcelas: 1 },
      { descricao: 'Lia', valor: 2000, categoria: 'Sem categoria', conta: 'c1', paga: true, forma: 'Pix' },
    ])
    expect(c.novos.every((i) => i.marcado && !i.erro)).toBe(true)
  })
  test('sem conta escolhida, explica e não marca', () => {
    const c = ver(montar(conta, reg('contas', 'c2', { nome: 'Outra' })), lerNotificacoes(linha('Você fez um Pix de R$ 5,00 para Lia', 'Banco Z')))
    expect(c.novos[0]).toMatchObject({ erro: 'Falta escolher a conta.', marcado: false })
  })
  test('escolhe o destino pelo nome do banco, pelo que foi salvo ou pelo único que existe', () => {
    const b = montar(conta, reg('contas', 'c2', { nome: 'Inter' }), cartao)
    expect(destinoDe('Nubank', {}, b)).toEqual({ conta: 'c1', cartao: 'k1' })
    expect(destinoDe('Nubank', { Nubank: { conta: 'c2' } }, b).conta).toBe('c2')
    expect(destinoDe('Desconhecido', { Desconhecido: { conta: 'apagada' } }, b)).toEqual({ conta: undefined, cartao: 'k1' })
  })
  test('o que foi digitado à mão no mesmo dia aparece como repetido, e "É outra" libera', () => {
    const b = montar(conta, reg('despesas', 'd', { descricao: 'Lia', valor: 2000, data: HOJE, paga: true, conta: 'c1', categoria: 'Lazer' }))
    const movs = lerNotificacoes(pix('20,00', '2026-12-29T10:00') + pix('20,00', '2026-12-29T18:00'))
    const c = ver(b, movs)
    // Um registro só pode explicar um aviso: o segundo é gasto novo.
    expect([c.novos.length, c.repetidos.length]).toEqual([1, 1])
    // Se não é aquele, o registro feito à mão passa a explicar o outro aviso.
    const umaSolta = ver(b, movs, { [c.repetidos[0].mov.chave]: { outra: true } })
    expect(umaSolta.repetidos.map((i) => i.mov.chave)).toEqual([c.novos[0].mov.chave])
    expect(ver(b, movs, Object.fromEntries(movs.map((m) => [m.chave, { outra: true }]))).novos).toHaveLength(2)
  })
  test('passagem de todo dia não é confundida com a de ontem', () => {
    const [ontem] = lerNotificacoes(pix('4,50', '2026-12-28T08:00', 'Onibus'))
    const b = montar(conta, reg('despesas', 'd', { descricao: 'Onibus', valor: 450, data: '2026-12-28', paga: true, conta: 'c1', categoria: 'Transporte', captura: ontem.chave, fonte: 'Nubank' }))
    expect(ver(b, lerNotificacoes(pix('4,50', '2026-12-29T08:00', 'Onibus'))).novos).toHaveLength(1)
  })
  test('o extrato reconhece o que as notificações já trouxeram, sem engolir o que faltou', () => {
    const b = montar(conta, ...[1, 2].map((n) => reg('despesas', `d${n}`, { descricao: 'Onibus', valor: 450, data: `2026-12-0${n}`, paga: true, conta: 'c1', categoria: 'Transporte', captura: `n${n}`, fonte: 'Nubank' })))
    const e = lerExtrato('Data;Descrição;Valor\n01/12/2026;Onibus;-4,50\n02/12/2026;Onibus;-4,50\n03/12/2026;Onibus;-4,50\n')!
    const c = ver(b, interpretarExtrato(e, false))
    expect([c.repetidos.map((i) => i.mov.data).sort(), c.novos.map((i) => i.mov.data)]).toEqual([['2026-12-01', '2026-12-02'], ['2026-12-03']])
  })
  test('paga a conta que estava a vencer em vez de criar outra', () => {
    const b = montar(conta, reg('despesas', 'luz', { descricao: 'Luz', valor: 12000, data: '2027-01-05', paga: false, conta: 'c1', categoria: 'Moradia' }))
    const [i] = ver(b, lerNotificacoes(linha('Pagamento de R$ 120,00 para CEMIG realizado'))).novos
    expect(i.baixa?.id).toBe('luz')
    expect(i.dados).toMatchObject({ descricao: 'Luz', data: '2027-01-05', paga: true, pagaEm: HOJE })
    expect(i.erro).toBeUndefined()
  })
  test('banco e Carteira avisando da mesma compra contam uma vez', () => {
    const movs = lerNotificacoes(linha('Compra de R$ 18,00 aprovada em STARBUCKS') + linha('R$ 18,00', 'Carteira', 'Starbucks', '2026-12-29T14:04'))
    const c = ver(montar(conta, cartao), movs)
    expect([c.novos.length, c.repetidos.length]).toEqual([1, 1])
  })
  test('segunda parcela no extrato pertence à compra já registrada', () => {
    const b = montar(cartao, reg('compras', 'x', { descricao: 'Loja', valor: 30000, parcelas: 3, cartao: 'k1', data: '2026-11-10', categoria: 'Compras' }))
    const e = lerExtrato('date,title,amount\n2026-12-10,Loja - Parcela 2/3,100.00\n2026-12-11,Outra - Parcela 2/3,70.00\n')!
    const c = ver(b, interpretarExtrato(e, true))
    expect([c.repetidos.map((i) => i.mov.descricao), c.novos.map((i) => i.mov.descricao)]).toEqual([['Loja'], ['Outra']])
  })
  test('parcelas da mesma compra no mesmo arquivo contam uma vez', () => {
    const e = lerExtrato('date,title,amount\n2026-11-10,Loja - Parcela 1/3,100.00\n2026-12-10,Loja - Parcela 2/3,100.00\n2026-12-11,Loja - Parcela 2/3,100.00\n')!
    const c = ver(montar(cartao), interpretarExtrato(e, true))
    // A segunda "2/3" é de outra compra, cuja primeira parcela não está aqui.
    expect([c.novos.map((i) => i.dados.valor).sort(), c.repetidos.length]).toEqual([[10000, 30000], 1])
  })
  test('aprende o nome e a categoria que a pessoa deu à loja', () => {
    const b = montar(reg('despesas', 'a', { descricao: 'Mercadinho', loja: 'Silva Com 012', categoria: 'Moradia' }))
    expect(lembrarLoja(b, 'compras', 'SILVA COM 044')).toEqual({ descricao: 'Mercadinho', categoria: 'Moradia' })
    expect(lembrarLoja(b, 'entradas', 'Silva Com')).toEqual({})
    expect([sugerirCategoria('compras', 'Mercado Livre'), sugerirCategoria('compras', 'Mercado Bom'), sugerirCategoria('entradas', 'SALARIO'), sugerirCategoria('compras', 'Xyz')]).toEqual(['Compras', 'Alimentação', 'Salário', undefined])
  })
  test('mudar o tipo aproveita um aviso que não foi entendido', () => {
    const [m] = lerNotificacoes(linha('Débito Zona Azul R$ 6,00'))
    expect(ver(montar(conta), [m]).fora).toHaveLength(1)
    expect(ver(montar(conta), [m], { [m.chave]: { tipo: 'despesas', descricao: 'Zona Azul' } }).novos[0].dados).toMatchObject({ valor: 600, descricao: 'Zona Azul' })
  })
})

describe('guardar', () => {
  beforeEach(async () => {
    await Promise.all(bd.tables.map((t) => t.clear()))
    await carregar()
    await salvar('contas', conta.dados, 'c1')
    await salvar('cartoes', cartao.dados, 'k1')
  })
  const conferirAgora = (movs: Movimento[]) => conferir(obterBanco(), movs, {}, {}, vistosAteAgora())
  const movs = lerNotificacoes(linha('Compra de R$ 30,00 APROVADA em IFOOD') + pix('20,00', '2026-12-29T10:00') + linha('Recebemos o pagamento da sua fatura no valor de R$ 30,00', 'Nubank', '', '2026-12-29T20:00'))

  test('guarda, não repete ao reler, nem depois de excluir', async () => {
    const c = conferirAgora(movs)
    // O pagamento só vale depois que a compra existir.
    expect(c.novos.filter((i) => i.marcado)).toHaveLength(2)
    await guardarCaptura(c.novos.filter((i) => i.marcado))
    const resto = conferirAgora(movs)
    expect(resto.novos.map((i) => [i.tipo, i.marcado])).toEqual([['pagamentos', true]])
    await guardarCaptura(resto.novos)
    await excluir(obterBanco().despesas[0])
    expect(conferirAgora(movs)).toMatchObject({ novos: [], repetidos: [], vistos: 3 })
  })
  const importar = async (csv: string, cartaoSim: boolean) => {
    const c = conferirAgora(interpretarExtrato(lerExtrato(csv)!, cartaoSim))
    await guardarCaptura(c.novos.filter((i) => i.marcado), c.repetidos)
    return c
  }
  test('linha já explicada em um extrato não rouba o registro da linha nova no seguinte', async () => {
    await salvar('despesas', { descricao: 'Onibus', valor: 450, data: '2026-12-01', paga: true, conta: 'c1', categoria: 'Transporte' })
    const dia1 = 'Data;Descrição;Valor\n01/12/2026;Onibus;-4,50\n'
    await importar(dia1, false)
    await importar(`${dia1}02/12/2026;Onibus;-4,50\n`, false)
    expect(obterBanco().despesas.map((r) => r.dados.data).sort()).toEqual(['2026-12-01', '2026-12-02'])
  })
  test('extrato corrige para parcelada a compra que o aviso trouxe à vista', async () => {
    await salvar('compras', { descricao: 'Loja', valor: 30000, parcelas: 1, cartao: 'k1', data: '2026-11-10', categoria: 'Compras' })
    await importar('date,title,amount\n2026-11-10,Loja - Parcela 1/3,100.00\n', true)
    await importar('date,title,amount\n2026-12-10,Loja - Parcela 2/3,100.00\n', true)
    expect(obterBanco().compras.map((r) => [r.dados.valor, r.dados.parcelas])).toEqual([[30000, 3]])
  })
  test('corrige também quando o extrato só tem a segunda parcela, e desfaz', async () => {
    await salvar('compras', { descricao: 'Loja', valor: 30000, parcelas: 1, cartao: 'k1', data: '2026-11-10', categoria: 'Compras' })
    const c = conferirAgora(interpretarExtrato(lerExtrato('date,title,amount\n2026-12-10,Loja - Parcela 2/3,100.00\n')!, true))
    const r = await guardarCaptura([], c.repetidos)
    expect(obterBanco().compras[0].dados.parcelas).toBe(3)
    await r.desfazer()
    expect([obterBanco().compras[0].dados.parcelas, vistosAteAgora().size]).toEqual([1, 0])
  })
  test('parcela seguinte continua pendente se a primeira não foi guardada', async () => {
    const movs = interpretarExtrato(lerExtrato('date,title,amount\n2026-11-10,Loja - Parcela 1/3,100.00\n2026-12-10,Loja - Parcela 2/3,100.00\n')!, true)
    await guardarCaptura([], conferirAgora(movs).repetidos)
    expect(conferirAgora(movs)).toMatchObject({ vistos: 0 })
  })
  test('desfazer apaga o que criou e devolve a conta a vencer', async () => {
    await salvar('despesas', { descricao: 'Lia', valor: 2000, data: '2027-01-02', paga: false, conta: 'c1', categoria: 'Lazer' }, 'lia')
    const c = conferirAgora(movs)
    const r = await guardarCaptura(c.novos.filter((i) => i.marcado), [], ['nx'])
    expect([r.quantos, obterBanco().despesas[0].dados.paga, obterBanco().compras.length]).toEqual([2, true, 1])
    await r.desfazer()
    expect([obterBanco().despesas[0].dados.paga, obterBanco().compras, obterConfig().capturas]).toEqual([false, undefined, []])
    expect(conferirAgora(movs).novos).toHaveLength(3)
  })
  test('dois pagamentos da mesma fatura não passam do valor dela', async () => {
    await salvar('compras', { descricao: 'x', valor: 3000, cartao: 'k1', data: '2026-12-01', parcelas: 1, categoria: 'Lazer' })
    const pagar = (h: string) => linha('Recebemos o pagamento da sua fatura no valor de R$ 30,00', 'Nubank', '', `2026-12-29T${h}`)
    const c = conferirAgora(lerNotificacoes(pagar('10:00') + pagar('11:00')))
    expect(await guardarCaptura(c.novos)).toMatchObject({ quantos: 1, faltaram: 1 })
  })
  test('backup leva o que já foi tratado e junta os dois aparelhos', async () => {
    await marcarVistas([{ chave: 'na' }, { chave: 'nb', uso: 'r1' }])
    const copia = await (await gerarBackup()).text()
    await bd.config.put({ chave: 'capturas', valor: ['nc'] })
    await importarBackup(copia)
    expect([...(obterConfig().capturas as string[])].sort()).toEqual(['na', 'nb>r1', 'nc'])
  })
})
