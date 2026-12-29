import Dexie, { type Table } from 'dexie'
import type { Arquivo, Registro, Versao } from './tipos'

/**
 * Uma única tabela guarda registros de todas as áreas. Criar uma área nova é só
 * descrevê-la em src/modelo: não exige migração nem reconstrução do banco.
 */
export class BancoLocal extends Dexie {
  registros!: Table<Registro, string>
  versoes!: Table<Versao, number>
  arquivos!: Table<Arquivo, string>
  config!: Table<{ chave: string; valor: unknown }, string>

  constructor(nome = 'minha-vida') {
    super(nome)
    this.version(1).stores({
      registros: 'id, colecao, excluidoEm',
      versoes: '++chave, registroId',
      arquivos: 'id',
      config: 'chave',
    })
  }
}

export const bd = new BancoLocal()
