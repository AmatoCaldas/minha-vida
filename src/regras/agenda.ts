import { achar, listar, type Banco, type Registro } from '../dados/tipos'
import { type Dia, diaNoMes, hoje, mesDe, somarDias, somarMeses } from './datas'
import { dinheiro } from './formato'
import { faturas } from './financeiro'

export interface Evento {
  /** Registro de origem: tocar no evento abre ele. */
  registroId: string
  colecao: string
  origem: string
  titulo: string
  data: Dia
  inicio?: string
  fim?: string
  cor?: string
  local?: string
  concluido?: boolean
  /** Minutos de antecedência definidos no próprio registro. */
  lembrete?: number
}

/** Origens que aparecem na Agenda e podem gerar lembrete. */
export const ORIGENS: Readonly<Record<string, string>> = {
  compromissos: 'Compromisso', tarefas: 'Tarefa', avaliacoes: 'Acadêmico', tccEtapas: 'TCC', edicoes: 'Prova da OAB',
  cronograma: 'Estudo OAB', revisoes: 'Revisão OAB', treinos: 'Treino', despesas: 'Conta a pagar', cartoes: 'Fatura',
  planosLeitura: 'Leitura bíblica', viagens: 'Viagem', datas: 'Data especial', projetos: 'Projeto', metas: 'Meta',
}

const evento = (r: Registro, data: Dia, titulo: string, extra: Partial<Evento> = {}): Evento => ({
  registroId: r.id, colecao: r.colecao, origem: ORIGENS[r.colecao] ?? '', titulo, data, ...extra,
})

/** Dias em que um compromisso acontece dentro do período. */
export function ocorrencias(d: { data: Dia; recorrencia?: string; ate?: Dia }, de: Dia, ate: Dia): Dia[] {
  const fim = d.ate && d.ate < ate ? d.ate : ate
  if (!d.data || d.data > fim) return []
  const passo = { 'Todo dia': 1, 'Toda semana': 7, 'A cada 2 semanas': 14 }[d.recorrencia ?? '']
  const dias: Dia[] = []
  if (passo) {
    const aFrente = Math.max(0, Math.ceil((Date.parse(de) - Date.parse(d.data)) / 86_400_000 / passo))
    for (let dia = somarDias(d.data, aFrente * passo); dia <= fim; dia = somarDias(dia, passo)) dias.push(dia)
    return dias
  }
  const meses = { 'Todo mês': 1, 'Todo ano': 12 }[d.recorrencia ?? '']
  if (!meses) return d.data >= de ? [d.data] : []
  for (let mes = mesDe(d.data); mes <= mesDe(fim); mes = somarMeses(mes, meses)) {
    const dia = diaNoMes(mes, Number(d.data.slice(8)))
    if (dia >= de && dia <= fim) dias.push(dia)
  }
  return dias
}

/** Reúne tudo que tem data nas áreas. Nada é copiado: a Agenda é só uma leitura. */
export function eventos(b: Banco, de: Dia, ate: Dia, ref: Dia = hoje()): Evento[] {
  const no = (dia?: Dia) => !!dia && dia >= de && dia <= ate
  const simples = (
    colecao: string,
    data: (d: Registro['dados']) => Dia | undefined,
    montar: (r: Registro) => { titulo: string } & Partial<Evento>,
    filtro: (d: Registro['dados']) => boolean = () => true,
  ) =>
    listar(b, colecao).flatMap((r) => {
      const dia = data(r.dados)
      if (!no(dia) || !filtro(r.dados)) return []
      const { titulo, ...extra } = montar(r)
      return [evento(r, dia!, titulo, extra)]
    })
  const disciplina = (r: Registro) => achar(b, 'disciplinas', r.dados.disciplina)?.dados.nome

  const lista: Evento[] = [
    ...listar(b, 'compromissos').flatMap((r) =>
      ocorrencias(r.dados as { data: Dia }, de, ate).map((dia) =>
        evento(r, dia, r.dados.titulo, {
          inicio: r.dados.inicio, fim: r.dados.fim, cor: r.dados.cor, local: r.dados.local, lembrete: r.dados.lembrete,
          concluido: (r.dados.concluidos ?? []).includes(dia),
        }),
      ),
    ),
    ...simples('tarefas', (d) => d.prazo, (r) => ({ titulo: r.dados.titulo, concluido: r.dados.status === 'Concluída' }), (d) => d.status !== 'Cancelada'),
    ...simples('avaliacoes', (d) => d.data, (r) => ({
      titulo: [r.dados.tipo, r.dados.titulo, achar(b, 'materias', r.dados.materia)?.dados.nome].filter(Boolean).join(' · '),
      inicio: r.dados.hora, concluido: !!r.dados.feita,
    })),
    ...simples('tccEtapas', (d) => d.prazo, (r) => ({ titulo: r.dados.titulo, concluido: r.dados.status === 'Concluída' })),
    ...simples('edicoes', (d) => d.data1, (r) => ({ titulo: `1ª fase · ${r.dados.nome}`, concluido: r.dados.data1 < ref })),
    ...simples('edicoes', (d) => d.data2, (r) => ({ titulo: `2ª fase · ${r.dados.nome}`, concluido: r.dados.data2 < ref })),
    ...simples('cronograma', (d) => d.data, (r) => ({ titulo: `Estudar ${disciplina(r) ?? ''}`.trim(), inicio: r.dados.hora, concluido: !!r.dados.feito })),
    ...simples('revisoes', (d) => d.data, (r) => ({ titulo: `Revisar ${r.dados.titulo}` }), (d) => !d.concluida),
    ...simples('treinos', (d) => d.data, (r) => ({ titulo: r.dados.modalidade, concluido: true })),
    ...simples('despesas', (d) => d.data, (r) => ({ titulo: `${r.dados.descricao} · ${dinheiro(r.dados.valor)}` }), (d) => !d.paga),
    ...simples('planosLeitura', (d) => d.fim, (r) => ({
      titulo: `Concluir ${r.dados.nome}`, concluido: !!r.dados.capitulos?.length && r.dados.capitulos.every((c: { feito?: boolean }) => c.feito),
    })),
    ...simples('projetos', (d) => d.prazo, (r) => ({ titulo: r.dados.nome, concluido: r.dados.status === 'Concluído' })),
    ...simples('metas', (d) => (d.periodo === 'Personalizada' ? d.prazo : undefined), (r) => ({ titulo: r.dados.nome })),
    ...listar(b, 'datas').flatMap((r) =>
      ocorrencias({ data: r.dados.data, recorrencia: r.dados.anual ? 'Todo ano' : undefined }, de, ate).map((dia) => evento(r, dia, r.dados.nome)),
    ),
    ...listar(b, 'viagens').flatMap((r) => {
      if (!r.dados.ida) return []
      const volta = r.dados.volta || r.dados.ida
      const dias: Evento[] = []
      for (let dia = r.dados.ida > de ? r.dados.ida : de; dia <= volta && dia <= ate; dia = somarDias(dia, 1)) {
        dias.push(evento(r, dia, r.dados.destino, { concluido: r.dados.status === 'Concluída' }))
      }
      return dias
    }),
    ...faturas(b, ref)
      .filter((f) => no(f.venceEm))
      .map((f) => evento(f.cartao, f.venceEm, `Fatura ${f.cartao.dados.nome} · ${dinheiro(f.pendente || f.total)}`, { concluido: f.situacao === 'Paga' })),
  ]
  return lista.sort((x, y) => x.data.localeCompare(y.data) || (x.inicio || '').localeCompare(y.inicio || '') || x.titulo.localeCompare(y.titulo, 'pt-BR'))
}
