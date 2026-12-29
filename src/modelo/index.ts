import { academico } from './academico'
import { cultura } from './cultura'
import { escrita } from './escrita'
import { espiritualidade } from './espiritualidade'
import { financeiro } from './financeiro'
import { oab } from './oab'
import { organizacao } from './organizacao'
import { saude } from './saude'
import type { Area, Colecao } from './tipos'
import { projetos, viagens, vidaPessoal } from './vida'

export type * from './tipos'

export const colecoes: readonly Colecao[] = [
  ...organizacao, ...academico, ...oab, ...saude, ...cultura, ...financeiro,
  ...escrita, ...espiritualidade, ...viagens, ...vidaPessoal, ...projetos,
]

const porId = new Map(colecoes.map((c) => [c.id, c]))
export const existeColecao = (id: string): boolean => porId.has(id)
export function colecao(id: string): Colecao {
  const c = porId.get(id)
  if (!c) throw new Error(`Coleção desconhecida: ${id}`)
  return c
}

/** Registros de apoio, que não precisam de entrada própria no índice da área. */
const OCULTAS = new Set(['tentativas', 'marcas'])
const area = (id: string, numeral: string, nome: string): Area => ({
  id, numeral, nome,
  colecoes: colecoes.filter((c) => c.area === id && !OCULTAS.has(c.id)).map((c) => c.id),
})

export const areas: readonly Area[] = [
  area('organizacao', 'I', 'Organização'),
  area('academico', 'II', 'Acadêmico'),
  area('oab', 'III', 'Exame da OAB'),
  area('saude', 'IV', 'Saúde e bem-estar'),
  area('cultura', 'V', 'Cultura'),
  area('financeiro', 'VI', 'Financeiro'),
  area('escrita', 'VII', 'Escrita'),
  area('espiritualidade', 'VIII', 'Espiritualidade'),
  area('viagens', 'IX', 'Viagens'),
  area('vida', 'X', 'Vida pessoal'),
  area('projetos', 'XI', 'Projetos e metas'),
]
export const obterArea = (id: string): Area | undefined => areas.find((a) => a.id === id)
