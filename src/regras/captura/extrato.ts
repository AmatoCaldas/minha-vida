import type { Dia } from '../datas'
import { lerNumero, semAcento } from '../formato'
import { lerMomento } from './notificacoes'
import { arrumarNome, digital, type Movimento, numerador } from './tipos'

export interface LinhaExtrato { data: Dia; /** Centavos, com o sinal do arquivo. */ valor: number; descricao: string; id?: string }
export interface Extrato {
  cartao: boolean
  banco: string
  conta: string
  linhas: LinhaExtrato[]
  /** No OFX gasto é negativo; nas faturas em CSV costuma ser positivo. Só decide quando as linhas não bastam. */
  gastoNegativo: boolean
  /** Linhas com data cujo valor não deu para ler: a tela mostra, para nada sumir. */
  ilegiveis: string[]
}

/** Bancos brasileiros ainda exportam em Windows-1252: tenta UTF-8 e, se não couber, usa ele. */
export function decodificar(b: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    return new TextDecoder('windows-1252').decode(b)
  }
}

function centavos(t: string): number | null {
  // "45,90 D", "45,90-" e "(45,90)" são jeitos de escrever débito.
  const m = /^\(?(.*?)\)?\s*([DC-])?$/i.exec(t.replace(/[−–]/g, '-').trim())!
  const debito = /^\(.*\)$/.test(t.trim()) || /^[d-]$/i.test(m[2] ?? '')
  const x = `${debito && !m[1].includes('-') ? '-' : ''}${m[1]}`
  // "1,234.56": vírgula de milhar, comum em arquivos exportados em inglês.
  const n = lerNumero(/,\d{3}\.\d{1,2}$/.test(x) ? x.replace(/,/g, '') : x)
  return n === null ? null : Math.round(n * 100)
}

function lerOfx(t: string): Extrato {
  const campo = (bloco: string, nome: string) =>
    (new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i').exec(bloco)?.[1] ?? '').trim().replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
  const ilegiveis: string[] = []
  const linhas = t.split(/<STMTTRN>/i).slice(1).flatMap((b): LinhaExtrato[] => {
    const d = campo(b, 'DTPOSTED')
    const data = lerMomento(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`)?.data
    const valor = centavos(campo(b, 'TRNAMT'))
    const descricao = campo(b, 'MEMO') || campo(b, 'NAME')
    if (!data || valor === null) ilegiveis.push([d, descricao, campo(b, 'TRNAMT')].filter(Boolean).join(' · '))
    return data && valor ? [{ data, valor, descricao, id: campo(b, 'FITID') }] : []
  })
  return { cartao: /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(t), banco: arrumarNome(campo(t, 'ORG')), conta: digital(campo(t, 'ACCTID')), linhas, gastoNegativo: true, ilegiveis }
}

/** Lê CSV com aspas. O separador é o que mais aparece fora delas. */
export function lerCsv(t: string): string[][] {
  const semAspas = t.slice(0, 4000).replace(/"[^"]*"/g, '')
  const sep = [';', '\t', ','].map((s) => [s, semAspas.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const linhas: string[][] = [[]]
  let celula = ''
  let aspas = false
  const fechar = () => { linhas.at(-1)!.push(celula.trim()); celula = '' }
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) {
      if (c !== '"') celula += c
      else if (t[i + 1] === '"') { celula += '"'; i++ } else aspas = false
    } else if (c === '"') aspas = true
    else if (c === sep) fechar()
    else if (c === '\n') { fechar(); linhas.push([]) } else if (c !== '\r') celula += c
  }
  fechar()
  return linhas.filter((l) => l.some(Boolean))
}

function lerPlanilha(t: string): Extrato | null {
  const tabela = lerCsv(t)
  const cabecas = tabela.map((l) => l.map(semAcento))
  const onde = cabecas.findIndex((l) => l.some((c) => /^(data|date|dt)\b/.test(c)) && l.some((c) => /^(valor|amount|credito|debito)/.test(c)))
  if (onde < 0) return null
  const h = cabecas[onde]
  const coluna = (r: RegExp) => h.findIndex((c) => r.test(c))
  const [data, valor, credito, debito, id] = [/^(data|date|dt)\b/, /^(valor|amount)/, /^credito/, /^debito/, /^(identificador|id)$/].map(coluna)
  const textos = h.flatMap((c, i) => (i !== data && /descri|titl|titulo|historico|estabelecimento|memo|lancamento/.test(c) ? [i] : []))
  const ilegiveis: string[] = []
  const linhas = tabela.slice(onde + 1).flatMap((l): LinhaExtrato[] => {
    const dia = lerMomento(l[data] ?? '')?.data
    const ler = (i: number) => (i < 0 ? 0 : centavos(l[i] ?? '') ?? 0)
    const v = valor >= 0 ? ler(valor) : Math.abs(ler(credito)) - Math.abs(ler(debito))
    const descricao = [...new Set(textos.map((i) => l[i]).filter(Boolean))].join(' - ')
    const brutos = (valor >= 0 ? [valor] : [credito, debito]).filter((i) => i >= 0).map((i) => l[i] ?? '')
    if (!/^saldo\b/i.test(descricao) && /\d/.test(l[data] ?? '') && (!dia || brutos.some((x) => x && centavos(x) === null))) {
      ilegiveis.push(l.filter(Boolean).join(' · '))
      return []
    }
    return dia && v && !/^saldo\b/i.test(descricao) ? [{ data: dia, valor: v, descricao, ...(id >= 0 && l[id] ? { id: l[id] } : {}) }] : []
  })
  return { cartao: h.includes('title') && h.includes('amount'), banco: '', conta: digital(h.join()), linhas, gastoNegativo: false, ilegiveis }
}

/** Reconhece OFX ou CSV pelo conteúdo. Devolve null se não for extrato. */
export function lerExtrato(bruto: string): Extrato | null {
  const t = bruto.replace(/^\ufeff/, '')
  return /<OFX>|<STMTTRN>/i.test(t) ? lerOfx(t) : lerPlanilha(t)
}

const RESERVA = /aplica[cç]|\brdb\b|\bcdb\b|resgat|caixinha|cofrinho|poupanca|investimento/
const formaDe = (t: string): string => (/pix/.test(t) ? 'Pix' : /boleto|titulo/.test(t) ? 'Boleto' : /transf|\bted\b|\bdoc\b/.test(t) ? 'Transferência' : 'Débito')

/** "Transferência enviada pelo Pix - Fulano - CPF - banco" vira "Fulano". */
function nomeNoExtrato(d: string): string {
  const partes = d.split(/\s+-\s+/)
  const util = partes.length > 1 && /^(transfer|compra|pagamento|pix|ted|boleto|debito|deposito)/.test(semAcento(partes[0])) ? partes[1] : d
  const curto = util.replace(/^(pix\s+(enviado|recebido|transf|qrs?)|compra\s+(no\s+|com\s+)?(cart[aã]o|d[eé]bito)(\s+d[eé]bito)?|rshop|pagto|ted|doc)\b\s*[-:]?\s*/i, '')
  return arrumarNome(curto || util).slice(0, 80)
}

const PARCELA = /\s*[-–(]?\s*(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|\bde\b)\s*(\d{1,2})\)?\s*$/i
function acharParcela(d: string): { n: number; de: number } | undefined {
  const m = PARCELA.exec(d)
  const [n, de] = m ? [Number(m[1]), Number(m[2])] : [0, 0]
  return de > 1 && de <= 48 && n >= 1 && n <= de ? { n, de } : undefined
}

function interpretarLinha(l: LinhaExtrato, cartao: boolean, gasto: boolean): Pick<Movimento, 'tipo' | 'motivo' | 'forma'> {
  const t = semAcento(l.descricao)
  if (cartao) {
    if (gasto) return { tipo: 'compras' }
    return /pagamento|pgto|pagto/.test(t) ? { tipo: 'pagamentos' } : { tipo: null, motivo: 'Estorno ou crédito no cartão: ajuste a compra original.' }
  }
  if (RESERVA.test(t)) return { tipo: null, motivo: 'Dinheiro guardado ou resgatado: registre em Reservas.' }
  if (/\bsaque\b/.test(t)) return { tipo: null, motivo: 'Saque: registre como transferência para a carteira.' }
  if (gasto) return /fatura|(pagamento|pgto|pagto)[^-]*cart/.test(t) ? { tipo: 'pagamentos' } : { tipo: 'despesas', forma: formaDe(t) }
  return /estorn|devoluc/.test(t) ? { tipo: null, motivo: 'Estorno ou devolução: ajuste o lançamento original.' } : { tipo: 'entradas' }
}

const CREDITO_NO_CARTAO = /pagamento|pgto|pagto|estorn/
export function interpretarExtrato(e: Extrato, cartao: boolean): Movimento[] {
  const numerar = numerador()
  // No cartão cada banco usa um sinal. Cada linha dá um voto; pagamento e estorno votam ao contrário.
  const votos = e.linhas.reduce((s, l) => s + (l.valor < 0 !== CREDITO_NO_CARTAO.test(semAcento(l.descricao)) ? 1 : -1), 0)
  const compraNegativa = !cartao || (votos ? votos > 0 : e.gastoNegativo)
  const origem = [cartao ? 'Extrato do cartão' : 'Extrato da conta', e.banco].filter(Boolean).join(' ')
  return e.linhas.map((l) => {
    const lido = interpretarLinha(l, cartao, l.valor < 0 === compraNegativa)
    const parcela = lido.tipo === 'compras' ? acharParcela(l.descricao) : undefined
    const primeira = parcela?.n === 1
    return {
      ...lido, meio: 'extrato', chave: `e${numerar([e.conta, l.data, l.valor, l.id || l.descricao].join('|')).chave}`,
      // A primeira parcela registra a compra inteira; as seguintes já estarão nela.
      valor: Math.abs(l.valor) * (primeira ? parcela.de : 1), parcelas: primeira ? parcela.de : 1, ...(parcela ? { parcela } : {}),
      descricao: nomeNoExtrato(parcela ? l.descricao.replace(PARCELA, '') : l.descricao),
      data: l.data, origem, texto: l.descricao,
    }
  })
}
