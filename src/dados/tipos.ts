/** Conteúdo de um registro. O formato de cada coleção é descrito em src/modelo. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Dados = Record<string, any>

export interface Registro {
  readonly id: string
  readonly colecao: string
  readonly criadoEm: number
  readonly atualizadoEm: number
  /** Preenchido quando o registro está na lixeira. */
  readonly excluidoEm?: number
  readonly dados: Dados
}

/** Versão anterior de um registro, guardada a cada edição. */
export interface Versao {
  readonly chave?: number
  readonly registroId: string
  readonly em: number
  readonly dados: Dados
}

export interface Arquivo {
  readonly id: string
  readonly nome: string
  readonly tipo: string
  readonly tamanho: number
  readonly criadoEm: number
  readonly conteudo: ArrayBuffer
}

/** Referência leve a um arquivo, guardada dentro dos dados do registro. */
export interface RefArquivo {
  readonly id: string
  readonly nome: string
  readonly tipo: string
  readonly tamanho: number
}

/** Todos os registros ativos em memória, agrupados por coleção. */
export type Banco = Readonly<Record<string, readonly Registro[]>>

const VAZIO: readonly Registro[] = []
export const listar = (banco: Banco, colecao: string): readonly Registro[] => banco[colecao] ?? VAZIO
export const achar = (banco: Banco, colecao: string, id: unknown): Registro | undefined =>
  id ? listar(banco, colecao).find((r) => r.id === id) : undefined
