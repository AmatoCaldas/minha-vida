import { achar, listar, type Banco, type Dados, type Registro } from '../dados/tipos'
import { type Dia, hoje, somarDias } from './datas'

/** Abaixo disto, um percentual de acertos diz pouco: a tela avisa. */
export const MINIMO_CONFIAVEL = 10

export interface Media { media: number; pesoAvaliado: number; pesoTotal: number }

/** Média ponderada das avaliações que já têm nota. */
export function mediaDaMateria(b: Banco, materiaId: string): Media | null {
  const todas = listar(b, 'avaliacoes').filter((a) => a.dados.materia === materiaId)
  const peso = (a: Registro) => a.dados.peso ?? 1
  const comNota = todas.filter((a) => typeof a.dados.nota === 'number' && peso(a) > 0)
  const pesoAvaliado = comNota.reduce((s, a) => s + peso(a), 0)
  if (!pesoAvaliado) return null
  return {
    media: comNota.reduce((s, a) => s + a.dados.nota * peso(a), 0) / pesoAvaliado,
    pesoAvaliado, pesoTotal: todas.reduce((s, a) => s + peso(a), 0),
  }
}

export function programaDaMateria(b: Banco, materiaId: string): { feitos: number; total: number } {
  const c = listar(b, 'conteudos').filter((x) => x.dados.materia === materiaId)
  return { feitos: c.filter((x) => x.dados.status !== 'Não estudado').length, total: c.length }
}

export const edicaoAtual = (b: Banco): Registro | undefined =>
  [...listar(b, 'edicoes')].filter((e) => e.dados.status === 'Em preparação').sort((x, y) => y.criadoEm - x.criadoEm)[0]

export const dataDaProva = (edicao: Registro): Dia | undefined =>
  edicao.dados.faseAtual === '2ª fase' ? edicao.dados.data2 : edicao.dados.data1

/** Assuntos que valem para a edição: os sem edital marcado valem para todas. */
export const assuntosDaEdicao = (b: Banco, edicaoId?: string): Registro[] =>
  listar(b, 'assuntos').filter((a) => !edicaoId || !a.dados.editais?.length || a.dados.editais.includes(edicaoId))
export const foiEstudado = (a: Registro): boolean => a.dados.status === 'Estudado' || a.dados.status === 'Revisado'

export interface Desempenho { id: string; nome: string; total: number; acertos: number }

/** Acertos por disciplina ou assunto, a partir das tentativas do banco de questões. */
export function desempenhoPor(b: Banco, campo: 'disciplina' | 'assunto', tentativas = listar(b, 'tentativas')): Desempenho[] {
  const grupos = new Map<string, Desempenho>()
  for (const t of tentativas) {
    const id = achar(b, 'questoes', t.dados.questao)?.dados[campo]
    const alvo = achar(b, campo === 'disciplina' ? 'disciplinas' : 'assuntos', id)
    if (!alvo) continue
    const g = grupos.get(alvo.id) ?? { id: alvo.id, nome: alvo.dados.nome ?? alvo.dados.titulo, total: 0, acertos: 0 }
    grupos.set(alvo.id, { ...g, total: g.total + 1, acertos: g.acertos + (t.dados.acertou ? 1 : 0) })
  }
  return [...grupos.values()].sort((x, y) => x.acertos / x.total - y.acertos / y.total)
}

export interface ResumoOab { minutos: number; questoes: number; respondidas: number; acertos: number; simulados: number; estudados: number; assuntos: number }

/**
 * Números da preparação. Com `de`/`ate`, só o período. Sem edição, soma todas.
 * `questoes` inclui as feitas fora do app; o percentual usa só as `respondidas` aqui, que têm acerto conhecido.
 */
export function resumoOab(b: Banco, edicaoId?: string, de = '0000', ate = '9999'): ResumoOab {
  const vale = (r: Registro) => (!edicaoId || !r.dados.edicao || r.dados.edicao === edicaoId) && r.dados.data >= de && r.dados.data <= ate
  const sessoes = listar(b, 'sessoes').filter((s) => s.dados.contexto === 'OAB' && vale(s))
  const tentativas = listar(b, 'tentativas').filter(vale)
  const assuntos = assuntosDaEdicao(b, edicaoId)
  return {
    minutos: sessoes.reduce((s, x) => s + (x.dados.minutos || 0), 0),
    questoes: tentativas.length + sessoes.reduce((s, x) => s + (x.dados.questoes || 0), 0),
    respondidas: tentativas.length,
    acertos: tentativas.filter((t) => t.dados.acertou).length,
    simulados: listar(b, 'simulados').filter(vale).length,
    estudados: assuntos.filter(foiEstudado).length, assuntos: assuntos.length,
  }
}

export const lerIntervalos = (texto: unknown): number[] =>
  String(texto ?? '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0)

/** Dados da revisão depois de concluída: marca a próxima ou encerra quando os intervalos acabam. */
export function concluirRevisao(d: Dados, dia: Dia = hoje()): Dados {
  const feitas = [...(d.feitas ?? []), { data: dia }]
  const proximo = lerIntervalos(d.intervalos)[feitas.length - 1]
  return proximo ? { ...d, feitas, data: somarDias(dia, proximo) } : { ...d, feitas, concluida: true }
}

export type Nivel = 'Fácil' | 'Médio' | 'Difícil'

/** Repetição espaçada simples: difícil volta amanhã, médio em 3 dias, fácil dobra a cada acerto seguido. */
export function responderCartao(d: Dados, nivel: Nivel, dia: Dia = hoje()): Dados {
  const historico: { data: Dia; nivel: string }[] = [...(d.historico ?? []), { data: dia, nivel }]
  let faceis = 0
  for (let i = historico.length - 1; i >= 0 && historico[i].nivel === 'Fácil'; i--) faceis++
  const dias = nivel === 'Difícil' ? 1 : nivel === 'Médio' ? 3 : Math.min(120, 7 * 2 ** (faceis - 1))
  return { ...d, nivel, historico, proxima: somarDias(dia, dias) }
}

const PESO: Record<string, number> = { 'Difícil': 0, 'Médio': 1, 'Fácil': 3 }
/** Cartões vencidos, dos mais difíceis para os mais fáceis. Os novos entram depois dos difíceis. */
export const cartoesParaHoje = (b: Banco, ref: Dia = hoje()): Registro[] =>
  listar(b, 'flashcards')
    .filter((c) => !c.dados.proxima || c.dados.proxima <= ref)
    .sort((x, y) => (PESO[x.dados.nivel] ?? 2) - (PESO[y.dados.nivel] ?? 2) || (x.dados.proxima ?? '').localeCompare(y.dados.proxima ?? ''))
