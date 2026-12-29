import { describe, expect, test } from 'vitest'
import { colecao, colecoes } from '../src/modelo'
import { buscar } from '../src/regras/busca'
import { assuntosDaEdicao, cartoesParaHoje, concluirRevisao, desempenhoPor, edicaoAtual, mediaDaMateria, programaDaMateria, responderCartao, resumoOab } from '../src/regras/estudos'
import { medir, periodoDaMeta, progressoMeta } from '../src/regras/metas'
import { mediaRecente, metasDoAno, minutosDeSono, nutricaoNoDia, progressoTreinos, sequencia, situacaoHabito } from '../src/regras/saude'
import { dadosIniciais, validar } from '../src/regras/validacao'
import { montar, reg } from './ajuda'

describe('modelo', () => {
  test('toda referência aponta para algo que existe e todo registro vazio tem título', () => {
    const ids = new Set(colecoes.map((c) => c.id))
    for (const c of colecoes) {
      const campos = new Set(c.campos.map((f) => f.id))
      expect(campos.size, c.id).toBe(c.campos.length)
      for (const f of [...c.campos, ...c.campos.flatMap((x) => x.subcampos ?? [])]) if (f.ref) expect(ids.has(f.ref), `${c.id}.${f.id}`).toBe(true)
      for (const f of c.filhos ?? []) expect(colecao(f.colecao).campos.some((x) => x.id === f.campo && x.ref === c.id), `${c.id}>${f.colecao}`).toBe(true)
      for (const x of [c.agrupar, c.capa, c.concluir?.campo]) if (x) expect(campos.has(x), `${c.id}.${x}`).toBe(true)
      const d = dadosIniciais(c)
      expect(() => [c.titulo(d, {}), c.detalhe?.(d, {}), c.valor?.(d, {})], c.id).not.toThrow()
    }
    expect(() => colecao('nada')).toThrow()
  })
})
describe('validação', () => {
  test('obrigatórios, limites, datas e links', () => {
    expect(validar(colecao('treinos'), { data: '2026-02-30', minutos: 9999 }, {})).toEqual({ data: 'Data inválida.', modalidade: 'Preencha este campo.', minutos: 'O máximo é 1.440.' })
    expect(validar(colecao('desejos'), { nome: 'x', link: 'javascript:alert(1)' }, {})).toHaveProperty('link')
    expect(validar(colecao('despesas'), { ...dadosIniciais(colecao('despesas')), descricao: 'a', valor: 0, categoria: 'x', conta: 'c' }, {})).toHaveProperty('valor')
    expect(validar(colecao('refeicoes'), { data: '2026-01-01', refeicao: 'Almoço', itens: [{ kcal: 2 }] }, {}).itens).toContain('Item 1')
  })
  test('campo escondido não bloqueia e regra entre campos funciona', () => {
    expect(validar(colecao('metas'), { nome: 'a', fonte: 'Treinos', periodo: 'Anual', alvo: 1 }, {})).toEqual({})
    expect(validar(colecao('compromissos'), { titulo: 'a', data: '2026-01-01', inicio: '10:00', fim: '09:00' }, {})).toHaveProperty('fim')
    const b = montar(reg('sono', 's', { data: '2026-01-01' }))
    const noite = { data: '2026-01-01', dormiu: '23:00', acordou: '07:00' }
    expect(validar(colecao('sono'), noite, b)).toHaveProperty('data')
    expect(validar(colecao('sono'), noite, b, 's')).toEqual({})
  })
})
describe('saúde', () => {
  test('meta de treinos do ano, com projeção só quando há base', () => {
    const b = montar(...Array.from({ length: 50 }, (_, i) => reg('treinos', `t${i}`, { data: `2026-0${1 + (i % 6)}-10` })), reg('treinos', 'velho', { data: '2025-05-05' }))
    expect(progressoTreinos(b, '2026-07-02')).toMatchObject({ feitos: 50, meta: 200, faltam: 150, projecao: 100 })
    expect(progressoTreinos(b, '2026-01-05').projecao).toBeNull()
  })
  test('metas valem até a próxima mudança', () => {
    const b = montar(reg('metasSaude', 'a', { ano: 2026, treinos: 180 }), reg('metasSaude', 'b', { ano: 2028, treinos: 220 }))
    expect([2025, 2026, 2027, 2028].map((a) => metasDoAno(b, a).treinos)).toEqual([200, 180, 180, 220])
  })
  test('sono atravessa a meia-noite', () => expect([minutosDeSono({ dormiu: '23:30', acordou: '07:00' }), minutosDeSono({ dormiu: '01:00', acordou: '08:00' })]).toEqual([450, 420]))
  test('nutrição soma o dia e média ignora dias sem registro', () => {
    const b = montar(reg('refeicoes', 'r', { data: '2026-01-02', itens: [{ kcal: 100, proteinas: 5 }, { kcal: 50 }] }), reg('tela', 'x', { data: '2026-01-02', minutos: 100 }), reg('tela', 'y', { data: '2026-01-01', minutos: 200 }))
    expect(nutricaoNoDia(b, '2026-01-02')).toMatchObject({ kcal: 150, proteinas: 5, fibras: 0 })
    expect(mediaRecente(b.tela, (r) => r.dados.minutos, 7, '2026-01-02')).toEqual({ media: 150, dias: 2 })
    expect(mediaRecente([], () => 1, 7)).toBeNull()
  })
  test('sequência não quebra antes do dia acabar', () => {
    expect(sequencia(new Set(['2026-01-01', '2026-01-02']), '2026-01-03')).toBe(2)
    expect(sequencia(new Set(['2026-01-01']), '2026-01-03')).toBe(0)
  })
  test('hábito semanal conta semanas cumpridas', () => {
    const h = reg('habitos', 'h', { frequencia: 'Semanal', vezes: 2, inicio: '2026-01-01' })
    const m = (d: string) => reg('marcas', d, { habito: 'h', data: d })
    const s = situacaoHabito(montar(h, m('2026-03-02'), m('2026-03-04'), m('2026-03-10'), m('2026-03-11'), m('2026-03-16')), h, '2026-03-16')
    expect(s).toMatchObject({ sequencia: 2, naSemana: 1, alvoSemana: 2, feitoHoje: true })
  })
})
describe('estudos', () => {
  test('média ponderada só com o que tem nota', () => {
    const a = (id: string, peso: number, nota?: number) => reg('avaliacoes', id, { materia: 'm', peso, nota })
    expect(mediaDaMateria(montar(a('1', 1, 6), a('2', 2, 9), a('3', 1)), 'm')).toEqual({ media: 8, pesoAvaliado: 3, pesoTotal: 4 })
    expect(mediaDaMateria({}, 'm')).toBeNull()
    expect(programaDaMateria(montar(reg('conteudos', 'c', { materia: 'm', status: 'Estudado' }), reg('conteudos', 'd', { materia: 'm', status: 'Não estudado' })), 'm')).toEqual({ feitos: 1, total: 2 })
  })
  const b = montar(reg('edicoes', 'e1', { status: 'Encerrada' }), reg('edicoes', 'e2', { status: 'Em preparação' }), reg('disciplinas', 'd1', { nome: 'Ética' }), reg('disciplinas', 'd2', { nome: 'Penal' }),
    reg('assuntos', 'a1', { titulo: 'x', status: 'Revisado' }), reg('assuntos', 'a2', { titulo: 'y', status: 'Não iniciado', editais: ['e1'] }),
    reg('questoes', 'q1', { disciplina: 'd1' }), reg('questoes', 'q2', { disciplina: 'd2' }),
    reg('tentativas', 't1', { questao: 'q1', acertou: true, data: '2026-01-01', edicao: 'e1' }), reg('tentativas', 't2', { questao: 'q1', acertou: true, data: '2026-02-01', edicao: 'e2' }), reg('tentativas', 't3', { questao: 'q2', acertou: false, data: '2026-02-02', edicao: 'e2' }),
    reg('sessoes', 's1', { contexto: 'OAB', minutos: 60, questoes: 10, data: '2026-02-01', edicao: 'e2' }), reg('sessoes', 's2', { contexto: 'Faculdade', minutos: 30, data: '2026-02-01' }))
  test('números por edição preservam o histórico da anterior', () => {
    expect(edicaoAtual(b)?.id).toBe('e2')
    expect(assuntosDaEdicao(b, 'e2')).toHaveLength(1)
    expect(resumoOab(b, 'e2')).toMatchObject({ minutos: 60, questoes: 12, respondidas: 2, acertos: 1, estudados: 1, assuntos: 1 })
    expect(resumoOab(b)).toMatchObject({ respondidas: 3, acertos: 2, assuntos: 2 })
    expect(desempenhoPor(b, 'disciplina').map((d) => [d.nome, d.acertos, d.total])).toEqual([['Penal', 0, 1], ['Ética', 2, 2]])
  })
  test('revisão espaçada avança e encerra', () => {
    const r1 = concluirRevisao({ intervalos: '1, 7', data: '2026-01-01' }, '2026-01-01')
    expect(r1.data).toBe('2026-01-02')
    const r2 = concluirRevisao(r1, '2026-01-02')
    expect(r2.data).toBe('2026-01-09')
    expect(concluirRevisao(r2, '2026-01-09')).toMatchObject({ concluida: true, data: '2026-01-09' })
  })
  test('flashcard difícil volta amanhã, fácil se afasta, e difíceis vêm primeiro', () => {
    expect(responderCartao({}, 'Difícil', '2026-01-01').proxima).toBe('2026-01-02')
    const f = responderCartao({}, 'Fácil', '2026-01-01')
    expect(f.proxima).toBe('2026-01-08')
    expect(responderCartao(f, 'Fácil', '2026-01-08').proxima).toBe('2026-01-22')
    const c = montar(reg('flashcards', 'f', { nivel: 'Fácil', proxima: '2026-01-01' }), reg('flashcards', 'd', { nivel: 'Difícil', proxima: '2026-01-01' }), reg('flashcards', 'z', { nivel: 'Difícil', proxima: '2026-02-01' }), reg('flashcards', 'n', {}))
    expect(cartoesParaHoje(c, '2026-01-05').map((x) => x.id)).toEqual(['d', 'n', 'f'])
  })
})
describe('metas', () => {
  const ref = '2026-03-18'
  const b = montar(reg('livros', 'l', { status: 'Lido', termino: '2026-03-10', paginas: 300 }), reg('livros', 'l2', { status: 'Lendo', paginas: 100 }), reg('filmes', 'f', { data: '2026-03-01' }), reg('movimentos', 'm', { tipo: 'Depósito', valor: 5_000, data: ref }), reg('movimentos', 'm2', { tipo: 'Retirada', valor: 1_000, data: ref }),
    reg('sessoes', 's', { contexto: 'OAB', minutos: 90, questoes: 5, data: ref }), reg('tentativas', 't', { data: ref }), reg('tccEtapas', 'e', { status: 'Concluída' }), reg('marcas', 'x', { data: ref }), reg('projetos', 'p', { status: 'Concluído', conclusao: ref }), reg('tela', 'z', { data: ref, minutos: 120 }), reg('treinos', 'w', { data: '2026-01-01' }))
  const ano = { de: '2026-01-01', ate: '2026-12-31' }
  test.each([['Treinos', 1], ['Livros lidos', 1], ['Páginas lidas', 300], ['Filmes assistidos', 1], ['Dinheiro guardado', 40], ['Horas de estudo', 1.5], ['Horas de estudo da OAB', 1.5], ['Questões da OAB', 6], ['Etapas do TCC', 1], ['Hábitos cumpridos', 1], ['Projetos concluídos', 1], ['Média diária de tela (min)', 120], ['?', 0]])('mede %s', (f, v) => expect(medir(b, f, ano)).toBe(v))
  const meta = (d: object) => reg('metas', 'k', { fonte: 'Treinos', alvo: 2, ...d })
  test('períodos', () => {
    expect(periodoDaMeta(meta({ periodo: 'Semanal' }), ref)).toEqual({ de: '2026-03-16', ate: '2026-03-22' })
    expect(periodoDaMeta(meta({ periodo: 'Mensal' }), ref)).toEqual({ de: '2026-03-01', ate: '2026-03-31' })
    expect(periodoDaMeta(meta({ periodo: 'Diária' }), ref)).toEqual({ de: ref, ate: ref })
    expect(periodoDaMeta(meta({ periodo: 'Personalizada', inicio: 'a', prazo: 'b' }), ref)).toEqual({ de: 'a', ate: 'b' })
  })
  test('progresso automático, manual e de limite máximo', () => {
    expect(progressoMeta(b, meta({ periodo: 'Anual' }), ref)).toMatchObject({ atual: 1, fracao: 0.5, cumprida: false })
    expect(progressoMeta(b, meta({ fonte: 'Atualização manual', atual: 3 }), ref).cumprida).toBe(true)
    expect(progressoMeta(b, meta({ fonte: 'Média diária de tela (min)', alvo: 100, periodo: 'Anual' }), ref)).toMatchObject({ teto: true, cumprida: false })
  })
})
test('busca ignora acento e agrupa por área', () => {
  const b = montar(reg('livros', 'l', { titulo: 'Memórias Póstumas', autor: 'Machado' }), reg('tarefas', 't', { titulo: 'Devolver memorias', obs: 'biblioteca' }))
  expect(buscar(b, 'MEMÓRIAS').map((r) => r.colecao.id)).toEqual(['tarefas', 'livros'])
  expect(buscar(b, 'machado postumas')[0].registros[0].id).toBe('l')
  expect([buscar(b, 'zzz'), buscar(b, ' ')]).toEqual([[], []])
})
