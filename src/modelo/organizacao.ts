import { dataCurta } from '../regras/formato'
import { data, hora, longo, numero, obrigatorio, obs, opcao, personalizavel, PRIORIDADES, ref, texto, diaDeHoje } from './campos'
import type { Colecao } from './tipos'

export const NOMES_DAS_AREAS = [
  'Organização', 'Acadêmico', 'OAB', 'Saúde', 'Cultura', 'Financeiro', 'Escrita',
  'Espiritualidade', 'Viagens', 'Vida pessoal', 'Projetos',
] as const

export const organizacao: Colecao[] = [
  {
    id: 'compromissos', area: 'organizacao', nome: 'Compromisso', plural: 'Compromissos',
    titulo: (d) => d.titulo,
    detalhe: (d) => [dataCurta(d.data), d.inicio, d.local].filter(Boolean).join(' · '),
    agrupar: 'categoria',
    vazio: 'Aulas, consultas, encontros. O que tem dia e hora mora aqui.',
    campos: [
      texto('titulo', 'Título', obrigatorio),
      data('data', 'Data', diaDeHoje),
      hora('inicio', 'Início'),
      hora('fim', 'Término'),
      opcao('categoria', 'Categoria', ['Faculdade', 'Estudos', 'OAB', 'Trabalho', 'Saúde', 'Treinos', 'Pessoal', 'Família', 'Relacionamento', 'Viagens', 'Eventos'], personalizavel),
      texto('local', 'Local'),
      opcao('cor', 'Cor', ['Vinho', 'Rosé', 'Marrom', 'Taupe', 'Oliva'], { padrao: 'Vinho' }),
      opcao('recorrencia', 'Repete', ['Não repete', 'Todo dia', 'Toda semana', 'A cada 2 semanas', 'Todo mês', 'Todo ano'], { padrao: 'Não repete' }),
      data('ate', 'Repete até', { visivel: (d) => !!d.recorrencia && d.recorrencia !== 'Não repete' }),
      numero('lembrete', 'Lembrar quantos minutos antes', { padrao: 30, dica: 'Usado ao mandar para o Calendário do iPhone.' }),
      longo('descricao', 'Descrição'),
      obs,
    ],
    validar: (d) => ({
      ...(d.inicio && d.fim && d.fim <= d.inicio ? { fim: 'O término precisa ser depois do início.' } : {}),
      ...(d.ate && d.ate < d.data ? { ate: 'Precisa ser depois da data do compromisso.' } : {}),
    }),
  },
  {
    id: 'tarefas', area: 'organizacao', nome: 'Tarefa', plural: 'Tarefas', feminino: true,
    titulo: (d) => d.titulo,
    detalhe: (d) => [d.area, d.prazo && dataCurta(d.prazo)].filter(Boolean).join(' · '),
    valor: (d) => (d.prioridade === 'Alta' ? 'Alta' : ''),
    agrupar: 'status',
    concluir: { campo: 'status', feito: 'Concluída', aberto: 'Pendente' },
    ordem: (a, b) =>
      (a.dados.prazo || '9999').localeCompare(b.dados.prazo || '9999') ||
      PRIORIDADES.indexOf(a.dados.prioridade) - PRIORIDADES.indexOf(b.dados.prioridade),
    vazio: 'Nada pendente. Anote o que não pode ser esquecido.',
    campos: [
      texto('titulo', 'Título', obrigatorio),
      data('prazo', 'Prazo'),
      opcao('prioridade', 'Prioridade', PRIORIDADES, { padrao: 'Média' }),
      opcao('area', 'Área', NOMES_DAS_AREAS, personalizavel),
      opcao('status', 'Status', ['Pendente', 'Em andamento', 'Concluída', 'Cancelada'], { padrao: 'Pendente' }),
      ref('materia', 'Matéria', 'materias', { visivel: (d) => d.area === 'Acadêmico' || !!d.materia }),
      ref('etapaTcc', 'Etapa do TCC', 'tccEtapas', { visivel: (d) => d.area === 'Acadêmico' || !!d.etapaTcc }),
      ref('projeto', 'Projeto', 'projetos', { visivel: (d) => d.area === 'Projetos' || !!d.projeto }),
      ref('viagem', 'Viagem', 'viagens', { visivel: (d) => d.area === 'Viagens' || !!d.viagem }),
      longo('descricao', 'Descrição'),
      obs,
    ],
  },
]
