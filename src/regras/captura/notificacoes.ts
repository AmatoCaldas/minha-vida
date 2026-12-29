import { type Dia, ehDia, hoje } from '../datas'
import { lerNumero, semAcento } from '../formato'
import { arrumarNome, type Movimento, numerador, type TipoMovimento } from './tipos'

/**
 * O Atalhos do iPhone acrescenta uma linha por notificação:
 *   @@ data | app | título | texto
 * O texto pode ter quebras de linha e barras; por isso cada aviso começa com a marca.
 */
export const MARCA = '@@'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dois = (n: string | number) => String(n).padStart(2, '0')
const montarDia = (a: string, m: string | number, d: string): Dia | null => {
  const dia = `${a.length === 2 ? `20${a}` : a}-${dois(m)}-${dois(d)}`
  return ehDia(dia) ? dia : null
}

/** Aceita a data em ISO, 29/12/2026 ou "29 de dez. de 2026", com ou sem hora. */
export function lerMomento(t: string): { data: Dia; hora?: string } | null {
  const hora = /(\d{1,2}):(\d{2})/.exec(t)
  const pronto = (data: Dia | null) => (data === null ? null : { data, ...(hora ? { hora: `${dois(hora[1])}:${hora[2]}` } : {}) })
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(t)
  if (iso) return pronto(montarDia(iso[1], iso[2], iso[3]))
  const barra = /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/.exec(t)
  if (barra) return pronto(montarDia(barra[3], barra[2], barra[1]))
  const extenso = /(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*\.?\s+(?:de\s+)?(\d{4})/.exec(semAcento(t))
  const mes = extenso ? MESES.indexOf(extenso[2]) : -1
  return extenso && mes >= 0 ? pronto(montarDia(extenso[3], mes + 1, extenso[1])) : null
}

const NUM = String.raw`R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`

/** Primeiro valor do texto que não seja limite nem saldo. */
function acharValor(texto: string): { centavos: number; porParcela: boolean } | null {
  for (const m of texto.matchAll(new RegExp(NUM, 'gi'))) {
    const antes = semAcento(texto.slice(Math.max(0, m.index - 32), m.index))
    if (/(limite|saldo|disponivel)[^.;!\n]*$/.test(antes)) continue
    const n = lerNumero(m[1])
    if (n) return { centavos: Math.round(n * 100), porParcela: /\d\s*(x|vezes|parcelas)\s*(de\s*)?$/.test(antes) }
  }
  return null
}

const COMPRA = /\bcompra\b/
const COMPRA_FEITA = /aprovad|realizad|efetuad|autorizad|credito|debito|voce fez|final \D{0,3}\d{4}|no valor|compra (de|no valor de) r\$/
/** Em ordem: o primeiro motivo que servir explica por que o aviso não vira lançamento. */
const FORA: [RegExp, string][] = [
  [/recusad|negad|nao (foi )?(aprovad|autorizad|realizad|concluid|efetuad)|falhou|saldo insuficiente/, 'A operação não foi concluída.'],
  [/estorn|devolvid|devoluc|cancelad/, 'Estorno ou cancelamento: ajuste a compra original.'],
]
const PROPAGANDA = /emprestimo|convite|\bganhe\b|contrate|aproveite|\boferta|simul[ea]\b|pre-?aprovad|liberad[ao]|sorteio|concorra|indique|promocao|separamos|credito pessoal/
const EFETIVADA = /(compra|pix|pagamento|transferencia)[^.]*(aprovad|realizad|efetuad|recebid|enviad)/
const FORA_SE_NAO_COMPRA: [RegExp, string][] = [
  [/agendad|agendamento/, 'Agendado: ainda não saiu da conta.'],
  [/\bsaque\b/, 'Saque: registre como transferência para a carteira.'],
  [/aplicac|aplicou|resgat|caixinha|cofrinho|voce guardou|rendeu|rendimento/, 'Dinheiro guardado ou resgatado: registre em Reservas.'],
]
const PAGOU_FATURA = /(pagamento|pagou|paga|pago)\b[^.]*\bfatura|fatura[^.]*\b(paga|quitada)\b|pagamento (de )?(seu )?cartao|pagamento[^.]*\bdo (seu )?cartao|recebemos (o )?(seu )?pagamento/
const FEITO = /receb|realizad|efetuad|confirmad|pagou|\bpag[ao]\b|aprovad|quitad/
const RECEBEU = /voce recebeu|recebid[ao]|recebimento|creditad[ao]|caiu na (sua )?conta|deposito|(te|lhe) (enviou|transferiu|mandou|pagou)|(enviou|transferiu|mandou)[^.]*para voce/
/** Crédito citado como meio de pagamento: vai para a fatura, não sai da conta agora. */
const NO_CREDITO = /\b(no|com|com o|com seu|pelo|via)( seu)?( cartao)?( de)? credito|(no|com|com o|com seu|pelo)( seu)? cartao[^.]*(credito|final)/
const PAGOU = /voce (pagou|enviou|transferiu|fez)|(pix|transferencia|\bted\b|\bdoc\b|pagamento|boleto|debito)[^.]*(enviad|realizad|efetuad|feit|aprovad|confirmad|\bpag[ao]\b|debitad|automatico)|pagamento de r\$/

function classificar(t: string, app: string): { tipo: TipoMovimento } | { motivo: string } {
  const barrado = FORA.find(([r]) => r.test(t))
  if (barrado) return { motivo: barrado[1] }
  if (PROPAGANDA.test(t) && !EFETIVADA.test(t)) return { motivo: 'Parece propaganda.' }
  if (COMPRA.test(t) && COMPRA_FEITA.test(t)) return { tipo: /debito/.test(t) && !/credito/.test(t) ? 'despesas' : 'compras' }
  const outro = FORA_SE_NAO_COMPRA.find(([r]) => r.test(t))
  if (outro) return { motivo: outro[1] }
  if (PAGOU_FATURA.test(t) && FEITO.test(t)) return { tipo: 'pagamentos' }
  if (/fatura|vencimento|vence (hoje|amanha|em)/.test(t)) return { motivo: 'Aviso de fatura ou vencimento.' }
  // "Pagamento recebido" sem dizer de quem tanto pode ser a fatura quanto alguém pagando.
  if (/pagamento (foi )?recebido(?! (de|por) [a-z])/.test(t) && !/voce recebeu/.test(t)) return { motivo: 'Pode ser entrada ou pagamento de fatura: você escolhe.' }
  if (RECEBEU.test(t)) return { tipo: 'entradas' }
  if (PAGOU.test(t)) return { tipo: NO_CREDITO.test(t) && !/debito/.test(t) ? 'compras' : 'despesas' }
  if (/wallet|carteira|apple pay/.test(semAcento(app))) return { tipo: 'compras' }
  return { motivo: 'Não reconheci como gasto nem como entrada.' }
}

const formaDe = (t: string): string =>
  /pix/.test(t) ? 'Pix' : /boleto/.test(t) ? 'Boleto' : /transferencia|\bted\b|\bdoc\b/.test(t) ? 'Transferência' : 'Débito'

const X = String.raw`([^\n]+?)`
/** Onde o nome da loja termina. */
const FIM = String.raw`(?=\s+(?:para o cart|no cart|com (?:o |seu |final)|cart[aã]o|no valor|valor|às|as \d|em \d|dia \d|foi |aprovad|realizad|via |pel[oa] |no d[eé]bito|no cr[eé]dito|n[ao] (?:sua|seu))|\s*[,;!(\n]|\.(?:\s|$)|\s+[-–]\s|$)`
const nome = (antes: string) => new RegExp(antes + X + FIM, 'gi')
const NOMES: Record<TipoMovimento, RegExp[]> = {
  compras: [
    nome(String.raw`aprovad[ao]\s+(?:em|no|na)\s+`), nome(String.raw`(?:estabelecimento:?|\bna loja|\bloja:)\s+`), nome(String.raw`final\s+\D{0,3}\d{4}\s*[-–:]\s*`),
    nome(String.raw`\bem\s+`), nome(String.raw`\b(?:no|na)\s+`), nome(`${NUM.replace('(', '(?:')}\\s+`),
  ],
  despesas: [nome(String.raw`aprovad[ao]\s+(?:em|no|na)\s+`), nome(String.raw`\b(?:para|pra)\s+`), nome(`${NUM.replace('(', '(?:')}\\s+(?:a|ao|à)\\s+`), nome(String.raw`\bem\s+`), nome(String.raw`(?:boleto|pagamento|d[eé]bito autom[aá]tico)(?:\s+(?:de|do|da)|:)\s+`)],
  entradas: [/^([^\n]+?)\s+(?:te|lhe)\s+(?:enviou|transferiu|mandou|pagou)/gim, nome(`${NUM.replace('(', '(?:')}\\s+de\\s+`), nome(String.raw`\bde\s+`)],
  pagamentos: [],
}
const RUIM = /^(r\$|sua\b|seu\b|uma?\b|cart[aã]o|conta\b|cr[eé]dito\b|d[eé]bito\b|\d{1,2}\/\d|\d{1,2}\s?(x|vezes|parcelas)\b|foi\b|aprovad|em\b|n[oa]\b|de\b|para\b|com\b|às\b|voc[eê]\b)/i

function acharNome(texto: string, tipo: TipoMovimento): string {
  for (const r of NOMES[tipo]) {
    for (const m of texto.matchAll(r)) {
      const limpo = m[1].trim()
      if (limpo.length > 1 && !RUIM.test(limpo) && /\p{L}/u.test(limpo)) return arrumarNome(limpo).slice(0, 80)
    }
  }
  return ''
}

function acharParcelas(t: string): number {
  const n = Number(/(\d{1,2})\s*(?:x\b|vezes|parcelas)/.exec(t)?.[1] ?? 1)
  return n >= 1 && n <= 48 ? n : 1
}

/** "em 29/12" dentro do texto vale mais que a hora em que o aviso chegou. */
function dataNoTexto(texto: string, aviso: Dia): Dia | null {
  const m = /(?:\bem|\bdia)\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?/i.exec(texto)
  if (!m) return null
  const dia = montarDia(m[3] ?? aviso.slice(0, 4), m[2], m[1])
  if (dia && dia > aviso && !m[3]) return montarDia(String(Number(aviso.slice(0, 4)) - 1), m[2], m[1])
  return dia && dia <= aviso ? dia : null
}

interface Aviso { momento: string; app: string; titulo: string; corpo: string }

function interpretar(a: Aviso, agora: Dia): Omit<Movimento, 'chave' | 'repetido'> {
  const lido = lerMomento(a.momento)
  const texto = [a.titulo, a.corpo].filter(Boolean).join('\n')
  const t = semAcento(texto)
  const valor = acharValor(texto)
  const parcelas = acharParcelas(t)
  const aviso = lido?.data ?? agora
  const base = {
    meio: 'notificacao' as const, origem: a.app || 'Notificações', texto, valor: 0, descricao: '', parcelas: 1, data: aviso,
    ...(lido ? {} : { dataIncerta: true }), ...(lido?.hora ? { hora: lido.hora } : {}),
  }
  if (!valor) return { ...base, tipo: null, motivo: /us\$|\busd\b|€|\beur\b/.test(t) ? 'Valor em outra moeda: registre em reais.' : 'Sem valor em reais.' }
  const centavos = valor.porParcela ? valor.centavos * parcelas : valor.centavos
  const c = classificar(t, a.app)
  if ('motivo' in c) return { ...base, tipo: null, motivo: c.motivo, valor: centavos, descricao: acharNome(texto, 'compras') }
  const daCarteira = /wallet|carteira|apple pay/.test(semAcento(a.app))
  return {
    ...base, tipo: c.tipo, valor: centavos,
    data: dataNoTexto(texto, aviso) ?? aviso,
    descricao: daCarteira && a.titulo ? arrumarNome(a.titulo) : acharNome(texto, c.tipo),
    parcelas: c.tipo === 'compras' ? parcelas : 1,
    ...(c.tipo === 'despesas' ? { forma: formaDe(t) } : {}),
  }
}

export function lerNotificacoes(bruto: string, agora: Dia = hoje()): Movimento[] {
  const texto = bruto.normalize('NFC').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const numerar = numerador()
  const [solto, ...marcados] = texto.split(MARCA)
  // Texto colado à mão, sem a marca: cada linha é um aviso de hoje.
  const soltos: Aviso[] = solto.split('\n').filter((l) => l.trim()).map((l) => ({ momento: '', app: '', titulo: '', corpo: l.trim() }))
  const avisos = marcados.filter((b) => b.trim()).map((b): Aviso => {
    const [momento, app, titulo, ...corpo] = b.split('|').map((x) => x.trim())
    return titulo === undefined ? { momento, app: '', titulo: '', corpo: b.trim() } : { momento, app, titulo, corpo: corpo.join(' | ') }
  })
  return [...soltos, ...avisos].map((a) => {
    const { chave, ordem } = numerar([a.momento || agora, a.app, a.titulo, a.corpo].join('|'))
    return { ...interpretar(a, agora), chave: `n${chave}`, ...(ordem ? { repetido: true } : {}) }
  })
}
