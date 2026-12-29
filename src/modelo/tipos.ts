import type { Banco, Dados, Registro } from '../dados/tipos'

export type TipoCampo =
  | 'texto' | 'longo' | 'numero' | 'dinheiro' | 'data' | 'mes' | 'hora' | 'opcao' | 'sim' | 'nota'
  | 'imagem' | 'arquivos' | 'link' | 'ref' | 'refs' | 'lista' | 'itens'

export interface Campo {
  id: string
  rotulo: string
  tipo: TipoCampo
  /** Para "opcao". Com `aberta`, a pessoa pode criar opções novas. */
  opcoes?: readonly string[]
  aberta?: boolean
  /** Coleção apontada por "ref" e "refs". */
  ref?: string
  /** Mostra só referências cujo campo `campo` tenha o mesmo valor do campo `igual` deste registro. */
  refFiltro?: { campo: string; igual: string }
  obrigatorio?: boolean
  padrao?: unknown | (() => unknown)
  dica?: string
  min?: number
  max?: number
  subcampos?: readonly Campo[]
  /** Para "itens": coleção cujos registros podem ser copiados como item. */
  modelo?: string
  visivel?: (d: Dados) => boolean
}

export interface Filho {
  colecao: string
  campo: string
  /** Só vínculo: não é excluído junto (ex.: despesas de uma viagem). */
  soVinculo?: boolean
}

export interface Colecao {
  id: string
  area: string
  nome: string
  plural: string
  feminino?: boolean
  titulo: (d: Dados, b: Banco) => string
  detalhe?: (d: Dados, b: Banco) => string
  valor?: (d: Dados, b: Banco) => string
  campos: readonly Campo[]
  /** Campo "opcao" usado como filtro no topo da lista. */
  agrupar?: string
  ordem?: (a: Registro, b: Registro) => number
  filhos?: readonly Filho[]
  /** Campo de imagem: a lista vira uma estante de capas. */
  capa?: string
  concluir?: { campo: string; feito: string | true; aberto: string | false; /** Campo que guarda o dia em que foi concluído. */ quando?: string }
  /** Ajusta outros campos do formulário quando um deles muda. */
  aoMudar?: (campo: string, d: Dados, b: Banco) => Dados
  /** Não pode ser excluída enquanto outros registros a citarem. */
  protegida?: boolean
  validar?: (d: Dados, b: Banco, id?: string) => Record<string, string>
  vazio: string
}

export interface Area {
  id: string
  nome: string
  numeral: string
  colecoes: readonly string[]
}
