import { listar, type Banco, type Registro } from '../dados/tipos'
import { META_MANUAL, META_TELA } from '../modelo/vida'
import { type Dia, anoDe, diaNoMes, diasNoMes, hoje, inicioDaSemana, mesDe, somarDias } from './datas'

export interface Periodo { de: Dia; ate: Dia }

export function periodoDaMeta(m: Registro, ref: Dia = hoje()): Periodo {
  switch (m.dados.periodo) {
    case 'Diária': return { de: ref, ate: ref }
    case 'Semanal': return { de: inicioDaSemana(ref), ate: somarDias(inicioDaSemana(ref), 6) }
    case 'Mensal': return { de: `${mesDe(ref)}-01`, ate: diaNoMes(mesDe(ref), diasNoMes(mesDe(ref))) }
    case 'Personalizada': return { de: m.dados.inicio, ate: m.dados.prazo }
    default: return { de: `${anoDe(ref)}-01-01`, ate: `${anoDe(ref)}-12-31` }
  }
}

/** Quanto uma fonte de dados somou no período. É a mesma conta usada na retrospectiva. */
export function medir(b: Banco, fonte: string, { de, ate }: Periodo): number {
  const no = (dia?: Dia) => !!dia && dia >= de && dia <= ate
  const registros = (c: string, campo = 'data') => listar(b, c).filter((r) => no(r.dados[campo]))
  const soma = (rs: readonly Registro[], campo: string) => rs.reduce((s, r) => s + (r.dados[campo] || 0), 0)
  const lidos = () => registros('livros', 'termino').filter((l) => l.dados.status === 'Lido')
  switch (fonte) {
    case 'Treinos': return registros('treinos').length
    case 'Livros lidos': return lidos().length
    case 'Páginas lidas': return soma(lidos(), 'paginas')
    case 'Filmes assistidos': return registros('filmes').length
    case 'Dinheiro guardado':
      return registros('movimentos').reduce((s, m) => s + (m.dados.tipo === 'Depósito' ? 1 : m.dados.tipo === 'Retirada' ? -1 : 0) * m.dados.valor, 0) / 100
    case 'Horas de estudo': return soma(registros('sessoes'), 'minutos') / 60
    case 'Horas de estudo da OAB': return soma(registros('sessoes').filter((s) => s.dados.contexto === 'OAB'), 'minutos') / 60
    case 'Questões da OAB': return registros('tentativas').length + soma(registros('sessoes').filter((s) => s.dados.contexto === 'OAB'), 'questoes')
    case 'Etapas do TCC': return listar(b, 'tccEtapas').filter((e) => e.dados.status === 'Concluída').length
    case 'Hábitos cumpridos': return registros('marcas').length
    case 'Projetos concluídos': return registros('projetos', 'conclusao').filter((p) => p.dados.status === 'Concluído').length
    case META_TELA: {
      const dias = registros('tela')
      return dias.length ? soma(dias, 'minutos') / dias.length : 0
    }
    default: return 0
  }
}

export interface ProgressoMeta {
  atual: number
  alvo: number
  fracao: number
  /** Meta de "no máximo": passar do alvo é ruim. */
  teto: boolean
  cumprida: boolean
  semDados: boolean
}

export function progressoMeta(b: Banco, m: Registro, ref: Dia = hoje()): ProgressoMeta {
  const { fonte, alvo } = m.dados
  const teto = fonte === META_TELA
  const atual = fonte === META_MANUAL ? m.dados.atual || 0 : medir(b, fonte, periodoDaMeta(m, ref))
  return { atual, alvo, teto, fracao: alvo ? Math.max(0, atual / alvo) : 0, semDados: teto && !atual, cumprida: teto ? atual > 0 && atual <= alvo : atual >= alvo }
}
