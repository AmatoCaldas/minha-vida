import { listar, type Banco, type Registro } from '../dados/tipos'
import { type Dia, anoDe, diasEntre, hoje, inicioDaSemana, minutosDe, somarDias } from './datas'

export interface MetasDeSaude {
  treinos: number
  agua: number
  sono: number
  tela?: number
  kcal?: number
  proteinas?: number
  carboidratos?: number
  gorduras?: number
  fibras?: number
}
const PADRAO: MetasDeSaude = { treinos: 200, agua: 2000, sono: 8 }

/** Metas do ano pedido ou, na falta, as do último ano cadastrado antes dele. */
export function metasDoAno(b: Banco, ano: number): MetasDeSaude {
  const validas = listar(b, 'metasSaude').filter((m) => m.dados.ano <= ano)
  const m = [...validas].sort((x, y) => y.dados.ano - x.dados.ano)[0]
  if (!m) return PADRAO
  const preenchidas = Object.fromEntries(Object.entries(m.dados).filter(([, v]) => typeof v === 'number'))
  return { ...PADRAO, ...preenchidas }
}

export interface ProgressoTreinos {
  feitos: number
  meta: number
  faltam: number
  semanaNecessaria: number
  /** Total previsto para o fim do ano no ritmo atual, ou null com menos de 4 semanas de ano. */
  projecao: number | null
}

export function progressoTreinos(b: Banco, ref: Dia = hoje()): ProgressoTreinos {
  const ano = anoDe(ref)
  const feitos = listar(b, 'treinos').filter((t) => anoDe(t.dados.data) === ano && t.dados.data <= ref).length
  const meta = metasDoAno(b, ano).treinos
  const faltam = Math.max(0, meta - feitos)
  const passados = diasEntre(`${ano}-01-01`, ref) + 1
  const restantes = diasEntre(ref, `${ano}-12-31`) + 1
  return {
    feitos, meta, faltam,
    semanaNecessaria: faltam / Math.max(1, restantes / 7),
    projecao: passados < 28 ? null : Math.round((feitos / passados) * (passados + restantes - 1)),
  }
}

export const aguaNoDia = (b: Banco, dia: Dia): number =>
  listar(b, 'agua').filter((a) => a.dados.data === dia).reduce((s, a) => s + a.dados.ml, 0)

export const NUTRIENTES = ['kcal', 'proteinas', 'carboidratos', 'gorduras', 'fibras'] as const
export type Nutriente = (typeof NUTRIENTES)[number]

export function nutricaoNoDia(b: Banco, dia: Dia): Record<Nutriente, number> {
  const itens = listar(b, 'refeicoes').filter((r) => r.dados.data === dia).flatMap((r) => r.dados.itens ?? [])
  return Object.fromEntries(NUTRIENTES.map((n) => [n, itens.reduce((s: number, i: Record<string, number>) => s + (i[n] || 0), 0)])) as Record<Nutriente, number>
}

/** Duração em minutos, inclusive quando a noite atravessa a meia-noite. */
export function minutosDeSono(d: { dormiu: string; acordou: string }): number {
  const total = minutosDe(d.acordou) - minutosDe(d.dormiu)
  return total <= 0 ? total + 1440 : total
}

/** Média de um valor diário nos últimos `dias`, contando só os dias com registro. */
export function mediaRecente(registros: readonly Registro[], valor: (r: Registro) => number, dias: number, ref: Dia = hoje()): { media: number; dias: number } | null {
  const de = somarDias(ref, -(dias - 1))
  const no = registros.filter((r) => r.dados.data >= de && r.dados.data <= ref)
  return no.length ? { media: no.reduce((s, r) => s + valor(r), 0) / no.length, dias: no.length } : null
}

/** Dias seguidos até hoje. Se hoje ainda não foi marcado, a sequência de ontem continua valendo. */
export function sequencia(dias: ReadonlySet<Dia>, ref: Dia = hoje()): number {
  let dia = dias.has(ref) ? ref : somarDias(ref, -1)
  let n = 0
  for (; dias.has(dia); dia = somarDias(dia, -1)) n++
  return n
}

export interface SituacaoHabito {
  habito: Registro
  feitoHoje: boolean
  marcaDeHoje?: Registro
  naSemana: number
  alvoSemana: number
  /** Em dias (diário) ou em semanas (semanal). */
  sequencia: number
  /** Cumprimento nos últimos 30 dias, de 0 a 1. */
  consistencia: number
}

export function situacaoHabito(b: Banco, habito: Registro, ref: Dia = hoje()): SituacaoHabito {
  const marcas = listar(b, 'marcas').filter((m) => m.dados.habito === habito.id)
  const dias = new Set<Dia>(marcas.map((m) => m.dados.data))
  const semanal = habito.dados.frequencia === 'Semanal'
  const alvoSemana = semanal ? habito.dados.vezes || 1 : 7
  const semana = inicioDaSemana(ref)
  const naSemanaDe = (ini: Dia) => [...dias].filter((d) => d >= ini && d <= somarDias(ini, 6)).length
  let seguidas = 0
  if (semanal) {
    let s = naSemanaDe(semana) >= alvoSemana ? semana : somarDias(semana, -7)
    for (; naSemanaDe(s) >= alvoSemana; s = somarDias(s, -7)) seguidas++
  }
  const inicio = habito.dados.inicio && habito.dados.inicio > somarDias(ref, -29) ? habito.dados.inicio : somarDias(ref, -29)
  const janela = Math.max(1, diasEntre(inicio, ref) + 1)
  const feitos = [...dias].filter((d) => d >= inicio && d <= ref).length
  return {
    habito, feitoHoje: dias.has(ref), marcaDeHoje: marcas.find((m) => m.dados.data === ref),
    naSemana: naSemanaDe(semana), alvoSemana,
    sequencia: semanal ? seguidas : sequencia(dias, ref),
    consistencia: Math.min(1, feitos / Math.max(1, (janela * alvoSemana) / 7)),
  }
}
