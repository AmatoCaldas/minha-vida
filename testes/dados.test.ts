import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { gerarBackup, importarBackup } from '../src/dados/backup'
import { bd } from '../src/dados/banco'
import { ajustar, carregar, configurar, esvaziarLixeira, excluir, ExclusaoBloqueada, listarLixeira, listarVersoes, obterBanco, obterConfig, restaurar, salvar, salvarVarios } from '../src/dados/loja'

const limpar = async () => {
  await Promise.all(bd.tables.map((t) => t.clear()))
  await carregar()
}
beforeEach(limpar)

describe('gravação', () => {
  test('sobrevive a recarregar e guarda versões anteriores', async () => {
    const r = await salvar('tarefas', { titulo: 'A' })
    await ajustar(r, { titulo: 'B' })
    await carregar()
    expect(obterBanco().tarefas.map((x) => x.dados.titulo)).toEqual(['B'])
    expect((await listarVersoes(r.id)).map((v) => v.dados.titulo)).toEqual(['A'])
  })
  test('grava tudo ou nada', async () => {
    await expect(salvarVarios([{ colecao: 'tarefas', dados: { titulo: 'ok' } }, { colecao: 'tarefas', dados: { titulo: () => 1 } }])).rejects.toThrow()
    await carregar()
    expect(obterBanco().tarefas).toBeUndefined()
  })
  test('configuração persiste', async () => {
    await configurar('tema', 'escuro')
    await carregar()
    expect(obterConfig().tema).toBe('escuro')
  })
})
describe('exclusão', () => {
  test('leva os filhos para a lixeira, preserva vínculos e restaura junto', async () => {
    const v = await salvar('viagens', { destino: 'Paraty' })
    await salvar('memorias', { titulo: 'Praia', viagem: v.id })
    await salvar('despesas', { descricao: 'Barco', viagem: v.id })
    await excluir(v)
    expect([obterBanco().viagens, obterBanco().memorias, obterBanco().despesas].map((x) => x.length)).toEqual([0, 0, 1])
    const lixo = await listarLixeira()
    expect(lixo).toHaveLength(2)
    await restaurar(lixo[0])
    expect([obterBanco().viagens, obterBanco().memorias].map((x) => x.length)).toEqual([1, 1])
  })
  test('conta com movimentos não pode ser excluída', async () => {
    const c = await salvar('contas', { nome: 'Nu' })
    await salvar('entradas', { descricao: 'x', conta: c.id })
    await expect(excluir(c)).rejects.toThrow(ExclusaoBloqueada)
    expect(obterBanco().contas).toHaveLength(1)
  })
  test('esvaziar a lixeira só apaga o que está nela', async () => {
    const a = await salvar('tarefas', { titulo: 'some' })
    await salvar('tarefas', { titulo: 'fica' })
    await excluir(a)
    await esvaziarLixeira()
    expect(await bd.registros.count()).toBe(1)
  })
})
describe('backup', () => {
  test('ida e volta completa, com arquivos usados e histórico', async () => {
    const conteudo = new Uint8Array([1, 2, 250]).buffer
    const ref = { id: 'arq', nome: 'a.pdf', tipo: 'application/pdf', tamanho: 3 }
    await bd.arquivos.bulkAdd([{ ...ref, criadoEm: 1, conteudo }, { ...ref, id: 'orfao', criadoEm: 1, conteudo }])
    const r = await salvar('materiais', { titulo: 'v1', anexos: [ref] })
    await ajustar(r, { titulo: 'v2' })
    const texto = await (await gerarBackup()).text()
    await limpar()
    expect(await importarBackup(texto)).toEqual({ novos: 1, atualizados: 0, mantidos: 0, ignorados: 0 })
    expect(obterBanco().materiais[0].dados.titulo).toBe('v2')
    expect(await listarVersoes(r.id)).toHaveLength(1)
    expect([...new Uint8Array((await bd.arquivos.get('arq'))!.conteudo)]).toEqual([1, 2, 250])
    expect(await bd.arquivos.count()).toBe(1)
    await importarBackup(texto)
    expect(await listarVersoes(r.id)).toHaveLength(1)
  })
  test('em conflito vale o mais recente, dos dois lados', async () => {
    const r = await salvar('tarefas', { titulo: 'antigo' })
    const antigo = await (await gerarBackup()).text()
    await new Promise((ok) => setTimeout(ok, 5))
    await ajustar(r, { titulo: 'novo' })
    expect(await importarBackup(antigo)).toMatchObject({ mantidos: 1 })
    expect(obterBanco().tarefas[0].dados.titulo).toBe('novo')
    const novo = JSON.parse(antigo)
    novo.registros[0] = { ...novo.registros[0], atualizadoEm: Date.now() + 1000, dados: { titulo: 'de outro aparelho' } }
    expect(await importarBackup(JSON.stringify(novo))).toMatchObject({ atualizados: 1 })
    expect(obterBanco().tarefas[0].dados.titulo).toBe('de outro aparelho')
  })
  test('recusa arquivo estranho e ignora registro inválido', async () => {
    await expect(importarBackup('oi')).rejects.toThrow('não é um backup')
    await expect(importarBackup('{}')).rejects.toThrow('não é um backup')
    await expect(importarBackup('{"formato":"minha-vida","versao":99,"registros":[]}')).rejects.toThrow('versão mais nova')
    expect(await importarBackup('{"formato":"minha-vida","versao":1,"registros":[{"id":"x","colecao":"nada"}]}')).toMatchObject({ ignorados: 1, novos: 0 })
  })
  test('backup adulterado não entra: descarta o campo estragado ou recusa o registro', async () => {
    const r = (id: string, colecao: string, dados: object) => ({ id, colecao, criadoEm: 1, atualizadoEm: 1, dados })
    const compra = { descricao: 'x', valor: 100, cartao: 'k', data: '2026-01-01', parcelas: 1, categoria: 'Lazer' }
    const pacote = {
      formato: 'minha-vida', versao: 1,
      registros: [
        r('a', 'compras', { ...compra, data: 20260101 }), r('b', 'compras', { ...compra, parcelas: 1e9 }),
        r('c', 'compras', { ...compra, obs: { x: 1 }, anexos: 'nada' }), r('d', 'desejos', { nome: 'y', link: 'javascript:alert(1)' }), null,
      ],
      versoes: [{ registroId: 'c', em: 1, dados: 'x' }, { registroId: 'c', em: 2, dados: compra }, null],
      config: [{ chave: 'painel', valor: 'x' }, { chave: 'tema', valor: 'escuro' }, { chave: '__proto__', valor: 1 }],
      arquivos: [{ id: 'z', nome: 'a', tipo: 'b', base64: '***' }, null],
    }
    expect(await importarBackup(JSON.stringify(pacote))).toMatchObject({ novos: 2, ignorados: 3 })
    expect(obterBanco().compras[0].dados).toEqual(compra)
    expect(obterBanco().desejos[0].dados).toEqual({ nome: 'y' })
    expect(obterConfig()).toEqual({ tema: 'escuro' })
    expect([await bd.arquivos.count(), await bd.versoes.count()]).toEqual([0, 1])
  })
})
