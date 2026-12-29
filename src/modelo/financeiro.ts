import { achar, type Banco } from '../dados/tipos'
import { hoje } from '../regras/datas'
import { fatura, faturas } from '../regras/financeiro'
import { dataCurta, dinheiro, nomeDoMes } from '../regras/formato'
import { arquivos, data, diaDeHoje, numero, obrigatorio, obs, opcao, personalizavel, ref, sim, texto, valor } from './campos'
import type { Campo, Colecao } from './tipos'

export const CATEGORIAS_DESPESA = [
  'Alimentação', 'Transporte', 'Saúde', 'Faculdade', 'Lazer', 'Compras', 'Beleza', 'Assinaturas', 'Viagens', 'Presentes', 'Moradia',
] as const
export const CATEGORIAS_VIAGEM = ['Transporte', 'Hospedagem', 'Alimentação', 'Passeios', 'Compras', 'Outros'] as const

const categoria = opcao('categoria', 'Categoria', CATEGORIAS_DESPESA, { ...personalizavel, obrigatorio: true })
const viagem = ref('viagem', 'Faz parte da viagem', 'viagens')
const categoriaViagem = opcao('categoriaViagem', 'Tipo de gasto na viagem', CATEGORIAS_VIAGEM, { visivel: (d) => !!d.viagem })
const positivo: Partial<Campo> = { obrigatorio: true, min: 1 }

const nomeConta = (b: Banco, id: unknown) => achar(b, 'contas', id)?.dados.nome
const nomeCartao = (b: Banco, id: unknown) => achar(b, 'cartoes', id)?.dados.nome
const linha = (...partes: unknown[]) => partes.filter(Boolean).join(' · ')

export const financeiro: Colecao[] = [
  {
    id: 'despesas', area: 'financeiro', nome: 'Despesa', plural: 'Despesas da conta', feminino: true,
    titulo: (d) => d.descricao,
    detalhe: (d, b) => linha(dataCurta(d.data), d.categoria, nomeConta(b, d.conta)),
    valor: (d) => dinheiro(d.valor),
    agrupar: 'categoria',
    concluir: { campo: 'paga', feito: true, aberto: false, quando: 'pagaEm' },
    vazio: 'Pix, débito, boleto ou dinheiro. Cartão de crédito tem lugar próprio.',
    campos: [
      texto('descricao', 'Descrição', obrigatorio),
      valor('valor', 'Valor', positivo),
      data('data', 'Data ou vencimento', diaDeHoje),
      categoria,
      sim('paga', 'Já foi paga', { padrao: true, dica: 'Desligue para contas a vencer: entram na Agenda e não mexem no saldo.' }),
      data('pagaEm', 'Paga em', { visivel: (d) => !!d.paga, dica: 'Em branco, vale a data acima. É o dia em que o dinheiro sai da conta.' }),
      ref('conta', 'Saiu da conta', 'contas', obrigatorio),
      opcao('forma', 'Forma de pagamento', ['Pix', 'Débito', 'Boleto', 'Dinheiro', 'Transferência'], { padrao: 'Pix' }),
      viagem, categoriaViagem,
      arquivos('anexos', 'Comprovantes'), obs,
    ],
    validar: (d): Record<string, string> =>
      d.paga && !d.pagaEm && d.data > hoje() ? { pagaEm: 'O vencimento é futuro: informe o dia em que pagou.' } : {},
  },
  {
    id: 'compras', area: 'financeiro', nome: 'Compra no cartão', plural: 'Compras no cartão', feminino: true,
    titulo: (d) => d.descricao,
    detalhe: (d, b) => linha(dataCurta(d.data), nomeCartao(b, d.cartao), d.parcelas > 1 && `${d.parcelas}x`),
    valor: (d) => dinheiro(d.valor),
    agrupar: 'categoria',
    vazio: 'A compra conta como gasto uma vez só. Pagar a fatura não conta de novo.',
    campos: [
      texto('descricao', 'Descrição', obrigatorio),
      valor('valor', 'Valor total', positivo),
      ref('cartao', 'Cartão', 'cartoes', obrigatorio),
      data('data', 'Data da compra', diaDeHoje),
      numero('parcelas', 'Número de parcelas', { obrigatorio: true, padrao: 1, min: 1, max: 48 }),
      categoria,
      { id: 'primeiraFatura', rotulo: 'Primeira fatura (mês do vencimento)', tipo: 'mes', dica: 'Em branco, o app calcula pelo fechamento do cartão.' },
      opcao('status', 'Status', ['Confirmada', 'Cancelada'], { padrao: 'Confirmada' }),
      viagem, categoriaViagem,
      arquivos('anexos', 'Comprovantes'), obs,
    ],
    validar: (d): Record<string, string> =>
      d.parcelas && !Number.isInteger(d.parcelas) ? { parcelas: 'Use um número inteiro.' } : {},
  },
  {
    id: 'entradas', area: 'financeiro', nome: 'Entrada', plural: 'Entradas', feminino: true,
    titulo: (d) => d.descricao,
    detalhe: (d, b) => linha(dataCurta(d.data), d.categoria, nomeConta(b, d.conta)),
    valor: (d) => dinheiro(d.valor),
    agrupar: 'categoria',
    vazio: 'Salário, estágio, mesada, reembolsos.',
    campos: [
      texto('descricao', 'Descrição', obrigatorio),
      valor('valor', 'Valor', positivo),
      data('data', 'Data', diaDeHoje),
      texto('origem', 'Origem'),
      opcao('categoria', 'Categoria', ['Salário', 'Estágio', 'Freelance', 'Presente', 'Reembolso', 'Rendimento'], personalizavel),
      ref('conta', 'Entrou na conta', 'contas', obrigatorio), obs,
    ],
  },
  {
    id: 'transferencias', area: 'financeiro', nome: 'Transferência', plural: 'Transferências', feminino: true,
    titulo: (d, b) => `${nomeConta(b, d.de) ?? '?'} → ${nomeConta(b, d.para) ?? '?'}`,
    detalhe: (d) => dataCurta(d.data),
    valor: (d) => dinheiro(d.valor),
    vazio: 'Entre contas suas. Não é receita nem despesa.',
    campos: [
      valor('valor', 'Valor', positivo),
      ref('de', 'De', 'contas', obrigatorio),
      ref('para', 'Para', 'contas', obrigatorio),
      data('data', 'Data', diaDeHoje), obs,
    ],
    validar: (d): Record<string, string> => (d.de && d.de === d.para ? { para: 'Escolha uma conta diferente.' } : {}),
  },
  {
    id: 'pagamentos', area: 'financeiro', nome: 'Pagamento de fatura', plural: 'Pagamentos de fatura',
    titulo: (d, b) => nomeCartao(b, d.cartao) ?? 'Fatura',
    detalhe: (d) => linha(d.fatura && nomeDoMes(d.fatura), `pago em ${dataCurta(d.data)}`),
    valor: (d) => dinheiro(d.valor),
    vazio: 'Sai da conta, mas não vira gasto novo: as compras já foram contadas.',
    campos: [
      ref('cartao', 'Cartão', 'cartoes', obrigatorio),
      { id: 'fatura', rotulo: 'Fatura (mês do vencimento)', tipo: 'mes', obrigatorio: true, dica: 'Ao escolher o cartão, vem a fatura pendente mais antiga.' },
      valor('valor', 'Valor pago', positivo),
      data('data', 'Data do pagamento', diaDeHoje),
      ref('conta', 'Saiu da conta', 'contas', obrigatorio), obs,
    ],
    aoMudar: (campo, d, b) => {
      const pendente = campo === 'cartao' ? faturas(b).find((f) => f.cartao.id === d.cartao && f.pendente > 0) : undefined
      return pendente ? { fatura: pendente.mes, valor: pendente.pendente } : {}
    },
    // Pagar uma fatura vazia, ou mais do que ela vale, faria saldo, fatura e limite discordarem.
    validar: (d, b, id): Record<string, string> => {
      const cartao = achar(b, 'cartoes', d.cartao)
      if (!cartao || !d.fatura || typeof d.valor !== 'number') return {}
      const semEste = { ...b, pagamentos: (b.pagamentos ?? []).filter((p) => p.id !== id) }
      const f = fatura(semEste, cartao, d.fatura)
      if (!f.total) return { fatura: 'Esta fatura não tem compras. Confira o mês do vencimento.' }
      return d.valor > f.pendente ? { valor: `Falta pagar ${dinheiro(f.pendente)} nesta fatura. Juros e multa entram como despesa.` } : {}
    },
  },
  {
    id: 'movimentos', area: 'financeiro', nome: 'Movimento de reserva', plural: 'Depósitos e retiradas',
    titulo: (d, b) => linha(d.tipo, achar(b, 'reservas', d.reserva)?.dados.nome),
    detalhe: (d) => dataCurta(d.data),
    valor: (d) => dinheiro(d.valor),
    agrupar: 'tipo',
    vazio: 'Guardar dinheiro não é gastar: não entra nas despesas.',
    campos: [
      ref('reserva', 'Reserva', 'reservas', obrigatorio),
      opcao('tipo', 'Tipo', ['Depósito', 'Retirada', 'Rendimento'], { padrao: 'Depósito', obrigatorio: true }),
      valor('valor', 'Valor', positivo),
      data('data', 'Data', diaDeHoje),
      ref('conta', 'Conta', 'contas', { visivel: (d) => d.tipo !== 'Rendimento', dica: 'De onde saiu ou para onde voltou. Em branco, não mexe em conta nenhuma.' }),
      obs,
    ],
  },
  {
    id: 'contas', area: 'financeiro', nome: 'Conta', plural: 'Contas bancárias', feminino: true, protegida: true,
    titulo: (d) => d.nome,
    detalhe: (d) => d.instituicao ?? '',
    valor: (d) => (d.arquivada ? 'Arquivada' : ''),
    vazio: 'Comece por aqui: cadastre sua conta com o saldo de hoje.',
    campos: [
      texto('nome', 'Nome', obrigatorio),
      texto('instituicao', 'Instituição'),
      valor('saldoInicial', 'Saldo inicial', { min: undefined, padrao: 0 }),
      data('desde', 'Data desse saldo', { ...diaDeHoje, dica: 'Movimentos anteriores a este dia não mexem no saldo.' }),
      sim('arquivada', 'Arquivada'), obs,
    ],
  },
  {
    id: 'cartoes', area: 'financeiro', nome: 'Cartão', plural: 'Cartões de crédito', protegida: true,
    titulo: (d) => d.nome,
    detalhe: (d) => `Fecha dia ${d.fechamento} · vence dia ${d.vencimento}`,
    valor: (d) => (d.arquivado ? 'Arquivado' : ''),
    vazio: 'Com o dia de fechamento, o app sabe em qual fatura cada compra cai.',
    campos: [
      texto('nome', 'Nome', obrigatorio),
      texto('instituicao', 'Instituição'),
      valor('limite', 'Limite total', obrigatorio),
      numero('fechamento', 'Dia de fechamento', { obrigatorio: true, min: 1, max: 31 }),
      numero('vencimento', 'Dia de vencimento', { obrigatorio: true, min: 1, max: 31 }),
      sim('arquivado', 'Arquivado'), obs,
    ],
  },
  {
    id: 'reservas', area: 'financeiro', nome: 'Caixinha ou reserva', plural: 'Caixinhas e reservas', feminino: true, protegida: true,
    titulo: (d) => d.nome,
    detalhe: (d) => linha(d.instituicao, d.objetivo),
    filhos: [{ colecao: 'movimentos', campo: 'reserva', soVinculo: true }],
    vazio: 'Um objetivo, uma meta e o quanto já juntou.',
    campos: [
      texto('nome', 'Nome', obrigatorio),
      texto('objetivo', 'Objetivo'),
      texto('instituicao', 'Instituição', { padrao: 'Nubank' }),
      valor('saldoInicial', 'Já tinha guardado', { padrao: 0 }),
      valor('meta', 'Meta'),
      sim('arquivada', 'Arquivada'), obs,
    ],
  },
]
