import { describe, expect, test } from 'vitest'
import { eventos, ocorrencias } from '../src/regras/agenda'
import { diasEntre, ehDia, inicioDaSemana, somarDias, somarMeses } from '../src/regras/datas'
import { duracao, lerNumero, relativo } from '../src/regras/formato'
import { gerarIcs } from '../src/regras/ics'
import { montar, reg } from './ajuda'

describe('datas', () => {
  test('somas atravessam mês, ano e bissexto', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29')
    expect(somarMeses('2026-01', -1)).toBe('2025-12')
    expect(diasEntre('2026-01-01', '2026-12-31')).toBe(364)
    expect(inicioDaSemana('2026-12-27')).toBe('2026-12-21')
  })
  test('rejeita dia que não existe', () => expect([ehDia('2026-02-30'), ehDia('2026-02-28'), ehDia('x')]).toEqual([false, true, false]))
})
describe('formato', () => {
  test.each([['1.234,56', 1234.56], ['R$ 10,5', 10.5], ['1.500', 1500], ['12.5', 12.5], ['', null], ['abc', null], ['1,2,3', null]])('lê %s', (t, v) => expect(lerNumero(t)).toBe(v))
  test('durações e datas relativas', () => {
    expect([duracao(45), duracao(60), duracao(125)]).toEqual(['45 min', '1h', '2h05'])
    expect([relativo('2026-03-02', '2026-03-01'), relativo('2026-02-20', '2026-03-01')]).toEqual(['amanhã', 'há 9 dias'])
  })
})
describe('recorrência', () => {
  test('semanal começa no período certo e respeita o fim', () => {
    expect(ocorrencias({ data: '2026-01-05', recorrencia: 'Toda semana', ate: '2026-03-16' }, '2026-03-01', '2026-03-31')).toEqual(['2026-03-02', '2026-03-09', '2026-03-16'])
  })
  test('mensal no dia 31 cai no último dia dos meses curtos', () => {
    expect(ocorrencias({ data: '2026-01-31', recorrencia: 'Todo mês' }, '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
  })
  test('anual, diária e única', () => {
    expect(ocorrencias({ data: '2001-05-10', recorrencia: 'Todo ano' }, '2026-01-01', '2026-12-31')).toEqual(['2026-05-10'])
    expect(ocorrencias({ data: '2026-01-01', recorrencia: 'Todo dia' }, '2026-01-30', '2026-02-02')).toHaveLength(4)
    expect(ocorrencias({ data: '2026-01-01' }, '2026-01-02', '2026-02-02')).toEqual([])
  })
})
describe('agenda integrada', () => {
  const b = montar(
    reg('compromissos', 'a', { titulo: 'Aula', data: '2026-03-02', recorrencia: 'Toda semana', inicio: '08:00', concluidos: ['2026-03-09'] }),
    reg('tarefas', 't', { titulo: 'Ler', prazo: '2026-03-03', status: 'Pendente' }), reg('tarefas', 't2', { titulo: 'Não', prazo: '2026-03-03', status: 'Cancelada' }),
    reg('materias', 'm', { nome: 'Civil' }), reg('avaliacoes', 'p', { titulo: 'P1', tipo: 'Prova', materia: 'm', data: '2026-03-04', hora: '19:00' }),
    reg('edicoes', 'e', { nome: '45º', data1: '2026-03-08' }), reg('disciplinas', 'd', { nome: 'Penal' }), reg('cronograma', 'c', { disciplina: 'd', data: '2026-03-05' }),
    reg('revisoes', 'r', { titulo: 'Prazos', data: '2026-03-06' }), reg('datas', 'n', { nome: 'Mãe', data: '1970-03-07', anual: true }), reg('viagens', 'v', { destino: 'Ouro Preto', ida: '2026-02-27', volta: '2026-03-02' }),
    reg('cartoes', 'k', { nome: 'Nu', fechamento: 1, vencimento: 9, limite: 1 }), reg('compras', 'x', { cartao: 'k', valor: 100, parcelas: 1, data: '2026-02-20' }),
    reg('despesas', 'l', { descricao: 'Luz', valor: 100, data: '2026-03-05', paga: false }))
  const lista = eventos(b, '2026-03-01', '2026-03-09', '2026-03-01')
  test('reúne as áreas, em ordem, sem canceladas', () => {
    expect(lista.map((e) => e.registroId)).toEqual(['v', 'v', 'a', 't', 'p', 'c', 'l', 'r', 'n', 'e', 'k', 'a'])
    expect(lista.map((e) => e.data)).toEqual([...lista.map((e) => e.data)].sort())
  })
  test('concluir um dia não conclui a série', () => expect(lista.filter((e) => e.registroId === 'a').map((e) => e.concluido)).toEqual([false, true]))
  test('exporta para o Calendário com alerta', () => {
    const ics = gerarIcs(lista, (e) => (e.colecao === 'tarefas' ? 1440 : e.colecao === 'avaliacoes' ? 60 : null), new Date('2026-03-01T12:00:00Z'))
    expect(ics).toContain('DTSTART:20260304T190000')
    expect(ics).toContain('TRIGGER:-PT60M')
    expect(ics).toContain('TRIGGER:-PT900M')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(12)
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
    expect(gerarIcs([lista[0]], () => 0)).toContain('TRIGGER:PT540M')
  })
})
