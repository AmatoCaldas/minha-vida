import { type Dia, type Mes, diasEntre, hoje, paraData } from './datas'

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** Dinheiro é guardado em centavos inteiros, para a soma nunca errar por arredondamento. */
export const dinheiro = (centavos: number): string => reais.format((centavos || 0) / 100)
export const numero = (n: number): string => (Number.isInteger(n) ? inteiro : decimal).format(n)
export const porcento = (fracao: number): string => `${Math.round(fracao * 100)}%`

export const duracao = (min: number): string => {
  const total = Math.round(min)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m} min`
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

const formatar = (dia: Dia, o: Intl.DateTimeFormatOptions) => paraData(dia).toLocaleDateString('pt-BR', o)
export const dataCurta = (dia?: Dia): string =>
  dia ? formatar(dia, { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ de /g, ' ').replace('.', '') : ''
export const dataLonga = (dia: Dia): string => formatar(dia, { weekday: 'long', day: 'numeric', month: 'long' })
export const nomeDoMes = (mes: Mes): string => formatar(`${mes}-01`, { month: 'long', year: 'numeric' })
export const mesCurto = (mes: Mes): string => formatar(`${mes}-01`, { month: 'short' }).replace('.', '')

export const relativo = (dia: Dia, ref: Dia = hoje()): string => {
  const n = diasEntre(ref, dia)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n === -1) return 'ontem'
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`
}

/** Lê "1.234,56", "1234.56" ou "1234" e devolve um número, ou null se não for número. */
export function lerNumero(texto: string): number | null {
  const t = texto.replace(/[R$\s]/g, '')
  if (!t) return null
  const normal = t.includes(',')
    ? t.replace(/\./g, '').replace(',', '.')
    : /^-?\d{1,3}(\.\d{3})+$/.test(t)
      ? t.replace(/\./g, '')
      : t
  return /^-?(\d+\.?\d*|\.\d+)$/.test(normal) ? Number(normal) : null
}

export const plural = (n: number, um: string, varios: string): string => `${numero(n)} ${n === 1 ? um : varios}`
export const semAcento = (t: string): string =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
