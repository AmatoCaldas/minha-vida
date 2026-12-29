import type { Dia } from '../datas'

/** Onde o lançamento vai morar: são os próprios ids das coleções do Financeiro. */
export type TipoMovimento = 'compras' | 'despesas' | 'entradas' | 'pagamentos'

/** Um lançamento lido de fora, ainda não conferido pela pessoa. */
export interface Movimento {
  /** Identidade estável: reler o mesmo arquivo não cria nada em dobro. */
  chave: string
  meio: 'notificacao' | 'extrato'
  /** null: não virou lançamento, e `motivo` diz por quê. */
  tipo: TipoMovimento | null
  motivo?: string
  /** Centavos, sempre positivo. Zero quando não havia valor em reais. */
  valor: number
  descricao: string
  data: Dia
  /** Verdadeiro quando a data não veio no texto e foi assumido o dia de hoje. */
  dataIncerta?: boolean
  hora?: string
  parcelas: number
  /** No extrato do cartão: esta linha é a parcela n de m. */
  parcela?: { n: number; de: number }
  forma?: string
  /** App do banco ou extrato de onde veio. */
  origem: string
  /** Mesmo aviso enviado duas vezes seguidas. */
  repetido?: boolean
  texto: string
}

/** Impressão digital curta e estável de um texto (cyrb53). */
export function digital(texto: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** Linhas idênticas no mesmo arquivo recebem um número de ordem, para nenhuma sumir. */
export function numerador(): (base: string) => { chave: string; ordem: number } {
  const vezes = new Map<string, number>()
  return (base) => {
    const chave = digital(base)
    const ordem = vezes.get(chave) ?? 0
    vezes.set(chave, ordem + 1)
    return { chave: ordem ? `${chave}.${ordem}` : chave, ordem }
  }
}

const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em'])
/** "PADARIA DO ZE" vira "Padaria do Ze"; nomes já escritos normalmente ficam como estão. */
export function arrumarNome(bruto: string): string {
  const x = bruto.replace(/\s+/g, ' ').replace(/^(pag|mp|pg|ec|sumup|picpay|mercadopago)\s?\*\s?/i, '').replace(/^[\s"'“”*:–-]+|[\s"'“”*:–-]+$/g, '')
  if (x !== x.toUpperCase()) return x
  return x.toLowerCase().split(' ').map((p, i) => (i && MIUDAS.has(p) ? p : p.replace(/\p{L}/u, (l) => l.toUpperCase()))).join(' ')
}
