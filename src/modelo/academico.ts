import { listar, achar } from '../dados/tipos'
import { dataCurta, duracao, numero as fmt } from '../regras/formato'
import { arquivos, data, diaDeHoje, hora, link, lista, longo, numero, obrigatorio, obs, opcao, personalizavel, ref, texto } from './campos'
import type { Colecao } from './tipos'

export const academico: Colecao[] = [
  {
    id: 'semestres', area: 'academico', nome: 'Semestre', plural: 'Semestres',
    titulo: (d) => d.nome, detalhe: (d) => [dataCurta(d.inicio), dataCurta(d.fim)].filter(Boolean).join(' a '),
    valor: (d) => (d.status === 'Em curso' ? 'Em curso' : ''),
    agrupar: 'status', filhos: [{ colecao: 'materias', campo: 'semestre' }],
    vazio: 'Comece pelo semestre atual e depois cadastre as matérias dele.',
    campos: [
      texto('nome', 'Semestre', { obrigatorio: true, dica: 'Ex.: 2027.1' }),
      data('inicio', 'Início das aulas'), data('fim', 'Fim das aulas'),
      opcao('status', 'Status', ['Em curso', 'Concluído', 'Planejado'], { padrao: 'Em curso' }), obs,
    ],
  },
  {
    id: 'materias', area: 'academico', nome: 'Matéria', plural: 'Matérias', feminino: true,
    titulo: (d) => d.nome,
    detalhe: (d, b) => [d.professor, achar(b, 'semestres', d.semestre)?.dados.nome].filter(Boolean).join(' · '),
    filhos: [
      { colecao: 'avaliacoes', campo: 'materia' }, { colecao: 'conteudos', campo: 'materia' },
      { colecao: 'aulas', campo: 'materia' }, { colecao: 'materiais', campo: 'materia' },
      { colecao: 'tarefas', campo: 'materia', soVinculo: true }, { colecao: 'sessoes', campo: 'materia', soVinculo: true },
    ],
    vazio: 'Cada matéria ganha uma página com aulas, provas, notas e materiais.',
    campos: [
      texto('nome', 'Nome da disciplina', obrigatorio), texto('professor', 'Professor(a)'),
      ref('semestre', 'Semestre', 'semestres'), numero('cargaHoraria', 'Carga horária (h)'),
      numero('media', 'Média para aprovação', { max: 100 }),
      longo('ementa', 'Ementa'), obs,
    ],
  },
  {
    id: 'avaliacoes', area: 'academico', nome: 'Avaliação ou trabalho', plural: 'Avaliações e trabalhos', feminino: true,
    titulo: (d) => d.titulo,
    detalhe: (d, b) => [d.tipo, achar(b, 'materias', d.materia)?.dados.nome, dataCurta(d.data)].filter(Boolean).join(' · '),
    valor: (d) => (typeof d.nota === 'number' ? fmt(d.nota) : ''),
    agrupar: 'tipo', concluir: { campo: 'feita', feito: true, aberto: false },
    vazio: 'Provas, trabalhos, leituras e apresentações. Vão para a Agenda sozinhos.',
    campos: [
      texto('titulo', 'Título', obrigatorio), ref('materia', 'Matéria', 'materias', obrigatorio),
      opcao('tipo', 'Tipo', ['Prova', 'Trabalho', 'Apresentação', 'Leitura', 'Exercício', 'Pesquisa'], { ...personalizavel, padrao: 'Prova' }),
      data('data', 'Data', diaDeHoje), hora('hora', 'Horário'),
      longo('conteudo', 'Conteúdo cobrado'),
      numero('peso', 'Peso', { padrao: 1 }), numero('nota', 'Nota', { max: 100 }),
      { id: 'feita', rotulo: 'Já foi feita ou entregue', tipo: 'sim' }, arquivos('anexos', 'Arquivos'), obs,
    ],
  },
  {
    id: 'conteudos', area: 'academico', nome: 'Conteúdo do programa', plural: 'Conteúdo programático',
    titulo: (d) => d.titulo, detalhe: (d, b) => achar(b, 'materias', d.materia)?.dados.nome ?? '',
    agrupar: 'status', concluir: { campo: 'status', feito: 'Estudado', aberto: 'Não estudado' },
    ordem: (a, b) => a.criadoEm - b.criadoEm,
    vazio: 'Os tópicos do programa. Marque os estudados para ver quanto falta.',
    campos: [
      texto('titulo', 'Assunto', obrigatorio), ref('materia', 'Matéria', 'materias', obrigatorio),
      opcao('status', 'Status', ['Não estudado', 'Estudado', 'Revisar'], { padrao: 'Não estudado' }), obs,
    ],
  },
  {
    id: 'aulas', area: 'academico', nome: 'Aula', plural: 'Aulas', feminino: true,
    titulo: (d) => d.conteudo || 'Aula', detalhe: (d, b) => [dataCurta(d.data), achar(b, 'materias', d.materia)?.dados.nome].filter(Boolean).join(' · '),
    vazio: 'O que foi dado em cada aula, com suas anotações.',
    campos: [
      ref('materia', 'Matéria', 'materias', obrigatorio), data('data', 'Data', diaDeHoje),
      texto('conteudo', 'Conteúdo ministrado'), longo('anotacoes', 'Anotações'), longo('revisar', 'Assuntos para revisar'), arquivos('anexos', 'Arquivos'),
    ],
  },
  {
    id: 'materiais', area: 'academico', nome: 'Material', plural: 'Materiais',
    titulo: (d) => d.titulo, detalhe: (d, b) => achar(b, 'materias', d.materia)?.dados.nome ?? '',
    vazio: 'PDFs, slides e links de cada matéria.',
    campos: [texto('titulo', 'Título', obrigatorio), ref('materia', 'Matéria', 'materias'), arquivos('anexos', 'Arquivos'), link('link', 'Link'), obs],
  },
  {
    id: 'sessoes', area: 'academico', nome: 'Sessão de estudo', plural: 'Sessões de estudo', feminino: true,
    titulo: (d, b) => (achar(b, 'disciplinas', d.disciplina) ?? achar(b, 'materias', d.materia))?.dados.nome ?? d.contexto,
    detalhe: (d, b) => [dataCurta(d.data), d.contexto, achar(b, 'assuntos', d.assunto)?.dados.titulo].filter(Boolean).join(' · '),
    valor: (d) => duracao(d.minutos ?? 0), agrupar: 'contexto',
    vazio: 'O cronômetro “Estudar agora” registra aqui. Dá para lançar à mão também.',
    campos: [
      data('data', 'Data', diaDeHoje), numero('minutos', 'Tempo estudado (min)', { obrigatorio: true, min: 1, max: 1440 }),
      opcao('contexto', 'Para', ['OAB', 'Faculdade', 'TCC'], { padrao: 'OAB', obrigatorio: true }),
      ref('materia', 'Matéria', 'materias', { visivel: (d) => d.contexto === 'Faculdade' }),
      ref('edicao', 'Edição do exame', 'edicoes', { visivel: (d) => d.contexto === 'OAB' }),
      opcao('fase', 'Fase', ['1ª fase', '2ª fase'], { padrao: '1ª fase', visivel: (d) => d.contexto === 'OAB' }),
      ref('disciplina', 'Disciplina', 'disciplinas', { visivel: (d) => d.contexto === 'OAB' }),
      ref('assunto', 'Assunto', 'assuntos', { refFiltro: { campo: 'disciplina', igual: 'disciplina' }, visivel: (d) => d.contexto === 'OAB' && !!d.disciplina }),
      longo('resumo', 'O que foi estudado'),
      numero('questoes', 'Questões resolvidas fora do app', { dica: 'As respondidas no banco de questões já contam sozinhas.' }),
      longo('duvidas', 'Dúvidas e pontos a rever'),
    ],
  },
  {
    id: 'tcc', area: 'academico', nome: 'TCC', plural: 'TCC',
    titulo: (d) => d.titulo || d.tema, detalhe: (d) => d.orientador ?? '',
    valor: (_d, b) => { const e = listar(b, 'tccEtapas'); return e.length ? `${e.filter((x) => x.dados.status === 'Concluída').length}/${e.length}` : '' },
    filhos: [{ colecao: 'tccEtapas', campo: 'tcc' }, { colecao: 'tccPesquisa', campo: 'tcc' }],
    vazio: 'Tema, etapas, prazos e banco de pesquisa do trabalho de conclusão.',
    campos: [
      texto('tema', 'Tema', obrigatorio), texto('titulo', 'Título provisório'), texto('orientador', 'Orientador(a)'),
      longo('problema', 'Problema de pesquisa'), longo('objetivoGeral', 'Objetivo geral'), longo('objetivos', 'Objetivos específicos'),
      longo('justificativa', 'Justificativa'), longo('metodologia', 'Metodologia'), longo('hipoteses', 'Hipóteses'), arquivos('anexos', 'Arquivos'), obs,
    ],
  },
  {
    id: 'tccEtapas', area: 'academico', nome: 'Etapa do TCC', plural: 'Etapas do TCC', feminino: true,
    titulo: (d) => d.titulo, detalhe: (d) => [d.status, dataCurta(d.prazo)].filter(Boolean).join(' · '),
    agrupar: 'status', concluir: { campo: 'status', feito: 'Concluída', aberto: 'A fazer' },
    filhos: [{ colecao: 'tarefas', campo: 'etapaTcc', soVinculo: true }],
    ordem: (a, b) => (a.dados.prazo || '9999').localeCompare(b.dados.prazo || '9999'),
    vazio: 'Projeto, capítulos, revisão, defesa. Cada etapa com seu prazo.',
    campos: [
      texto('titulo', 'Etapa', obrigatorio), ref('tcc', 'TCC', 'tcc', obrigatorio), data('prazo', 'Prazo'),
      opcao('status', 'Status', ['A fazer', 'Em andamento', 'Concluída'], { padrao: 'A fazer' }), lista('passos', 'Passos'), obs,
    ],
  },
  {
    id: 'tccPesquisa', area: 'academico', nome: 'Item de pesquisa', plural: 'Banco de pesquisa',
    titulo: (d) => d.titulo, detalhe: (d) => [d.tipo, d.autores].filter(Boolean).join(' · '), agrupar: 'tipo',
    vazio: 'Referências, citações e ideias para o texto.',
    campos: [
      texto('titulo', 'Título', obrigatorio), ref('tcc', 'TCC', 'tcc', obrigatorio),
      opcao('tipo', 'Tipo', ['Referência', 'Citação', 'Ideia', 'Material'], { padrao: 'Referência' }),
      texto('autores', 'Autores'), longo('citacao', 'Citação ou texto'), texto('pagina', 'Página'),
      link('link', 'Link'), arquivos('anexos', 'Arquivos'), obs,
    ],
  },
]
