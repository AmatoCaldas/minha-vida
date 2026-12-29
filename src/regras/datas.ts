/** Datas são sempre texto local AAAA-MM-DD: nada de UTC, que trocaria o dia à noite. */
export type Dia = string
export type Mes = string

const dois = (n: number) => String(n).padStart(2, '0')
export const paraDia = (d: Date): Dia => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
export const paraData = (dia: Dia): Date => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}
export const hoje = (): Dia => paraDia(new Date())
export const ehDia = (v: unknown): v is Dia =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && paraDia(paraData(v)) === v

export const somarDias = (dia: Dia, n: number): Dia => {
  const d = paraData(dia)
  d.setDate(d.getDate() + n)
  return paraDia(d)
}
export const diasEntre = (de: Dia, ate: Dia): number =>
  Math.round((paraData(ate).getTime() - paraData(de).getTime()) / 86_400_000)

export const mesDe = (dia: Dia): Mes => dia.slice(0, 7)
export const anoDe = (dia: Dia): number => Number(dia.slice(0, 4))
export const somarMeses = (mes: Mes, n: number): Mes => {
  const [a, m] = mes.split('-').map(Number)
  const total = a * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${dois((total % 12) + 1)}`
}
export const diasNoMes = (mes: Mes): number => {
  const [a, m] = mes.split('-').map(Number)
  return new Date(a, m, 0).getDate()
}
/** Dia do mês respeitando meses curtos: dia 31 em fevereiro vira 28 ou 29. */
export const diaNoMes = (mes: Mes, dia: number): Dia => `${mes}-${dois(Math.min(dia, diasNoMes(mes)))}`
export const mesesDoAno = (ano: number): Mes[] => Array.from({ length: 12 }, (_, i) => `${ano}-${dois(i + 1)}`)

/** A semana começa na segunda-feira. */
export const inicioDaSemana = (dia: Dia): Dia => somarDias(dia, -((paraData(dia).getDay() + 6) % 7))

export const intervalo = (de: Dia, ate: Dia): Dia[] =>
  Array.from({ length: Math.max(0, diasEntre(de, ate) + 1) }, (_, i) => somarDias(de, i))

export const minutosDe = (hora: string): number => {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}
