import { achar } from '../dados/tipos'
import { hoje } from '../regras/datas'
import { dataCurta, duracao, numero as fmt } from '../regras/formato'
import { arquivos, data, diaDeHoje, hora, itens, link, longo, numero, obrigatorio, obs, opcao, personalizavel, ref, refs, sim, texto } from './campos'
import type { Colecao } from './tipos'

const disciplina = ref('disciplina', 'Disciplina', 'disciplinas')
const assunto = ref('assunto', 'Assunto', 'assuntos', { refFiltro: { campo: 'disciplina', igual: 'disciplina' }, visivel: (d) => !!d.disciplina })
const edicao = ref('edicao', 'Edição do exame', 'edicoes')
const fase = opcao('fase', 'Fase', ['1ª fase', '2ª fase'], { padrao: '1ª fase' })
const nomeDisciplina = (d: { disciplina?: string }, b: Parameters<typeof achar>[0]) => achar(b, 'disciplinas', d.disciplina)?.dados.nome
export const LETRAS = ['A', 'B', 'C', 'D'] as const

/** Sugestão inicial para a 1ª fase. A lista é editável: confira sempre com o edital. */
export const DISCIPLINAS_SUGERIDAS = [
  'Ética Profissional', 'Filosofia do Direito', 'Direito Constitucional', 'Direitos Humanos', 'Direito Eleitoral',
  'Direito Internacional', 'Direito Financeiro', 'Direito Tributário', 'Direito Administrativo', 'Direito Ambiental',
  'Direito Civil', 'ECA', 'Direito do Consumidor', 'Direito Empresarial', 'Processo Civil', 'Direito Penal',
  'Processo Penal', 'Direito Previdenciário', 'Direito do Trabalho', 'Processo do Trabalho',
]

export const oab: Colecao[] = [
  {
    id: 'edicoes', area: 'oab', nome: 'Edição do exame', plural: 'Edições do exame', feminino: true,
    titulo: (d) => d.nome, detalhe: (d) => [d.faseAtual, dataCurta(d.faseAtual === '2ª fase' ? d.data2 : d.data1)].filter(Boolean).join(' · '),
    valor: (d) => (d.status === 'Em preparação' ? 'Atual' : (d.status ?? '')), protegida: true,
    vazio: 'Cadastre a edição que está preparando: a contagem de dias começa aqui.',
    campos: [
      texto('nome', 'Edição', { obrigatorio: true, dica: 'Ex.: 45º Exame de Ordem' }),
      opcao('status', 'Status', ['Em preparação', 'Aprovada', 'Não aprovada', 'Encerrada'], { padrao: 'Em preparação' }),
      opcao('faseAtual', 'Fase atual', ['1ª fase', '2ª fase'], { padrao: '1ª fase' }),
      data('data1', 'Data da 1ª fase'), data('data2', 'Data da 2ª fase'),
      opcao('area2', 'Área da 2ª fase', ['Administrativo', 'Civil', 'Constitucional', 'Empresarial', 'Penal', 'Trabalho', 'Tributário']),
      numero('metaMinutos', 'Meta diária de estudo (min)', { padrao: 120 }),
      numero('metaQuestoes', 'Meta diária de questões', { padrao: 20 }),
      numero('resultado1', 'Acertos na 1ª fase', { max: 80 }), numero('resultado2', 'Nota na 2ª fase', { max: 10 }),
      link('edital', 'Link do edital'), arquivos('anexos', 'Edital e arquivos'), obs,
    ],
  },
  {
    id: 'disciplinas', area: 'oab', nome: 'Disciplina', plural: 'Disciplinas', feminino: true, protegida: true,
    titulo: (d) => d.nome, ordem: (a, b) => a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'),
    filhos: [
      { colecao: 'assuntos', campo: 'disciplina' }, { colecao: 'questoes', campo: 'disciplina', soVinculo: true },
      { colecao: 'flashcards', campo: 'disciplina', soVinculo: true }, { colecao: 'materiaisOab', campo: 'disciplina', soVinculo: true },
      { colecao: 'sessoes', campo: 'disciplina', soVinculo: true },
    ],
    vazio: 'As disciplinas do edital, cada uma com seus assuntos.',
    campos: [
      texto('nome', 'Disciplina', obrigatorio), longo('resumo', 'Anotações e resumo'), longo('artigos', 'Artigos de lei importantes'),
      longo('sumulas', 'Súmulas e jurisprudências'), longo('atencao', 'Pontos de atenção'), arquivos('anexos', 'Arquivos'),
    ],
  },
  {
    id: 'assuntos', area: 'oab', nome: 'Assunto', plural: 'Assuntos do edital',
    titulo: (d) => d.titulo, detalhe: (d, b) => [nomeDisciplina(d, b), d.status].filter(Boolean).join(' · '),
    agrupar: 'status', ordem: (a, b) => a.criadoEm - b.criadoEm,
    vazio: 'Os tópicos do conteúdo programático e em que pé está cada um.',
    campos: [
      texto('titulo', 'Assunto', obrigatorio), ref('disciplina', 'Disciplina', 'disciplinas', obrigatorio),
      opcao('status', 'Status', ['Não iniciado', 'Estudando', 'Estudado', 'Revisado'], { padrao: 'Não iniciado' }),
      longo('subtopicos', 'Subtópicos'),
      refs('editais', 'Consta nos editais', 'edicoes', { dica: 'Deixe em branco se vale para todas as edições.' }), longo('resumo', 'Resumo'), obs,
    ],
  },
  {
    id: 'cronograma', area: 'oab', nome: 'Estudo planejado', plural: 'Cronograma',
    titulo: (d, b) => nomeDisciplina(d, b) ?? 'Estudo', detalhe: (d, b) => [dataCurta(d.data), d.hora, achar(b, 'assuntos', d.assunto)?.dados.titulo].filter(Boolean).join(' · '),
    valor: (d) => (d.minutos ? duracao(d.minutos) : ''), concluir: { campo: 'feito', feito: true, aberto: false },
    ordem: (a, b) => (a.dados.data + (a.dados.hora ?? '')).localeCompare(b.dados.data + (b.dados.hora ?? '')),
    vazio: 'Distribua as disciplinas pelos dias. O que atrasar pode ser remarcado de uma vez.',
    campos: [
      data('data', 'Data', diaDeHoje), hora('hora', 'Horário'), numero('minutos', 'Duração prevista (min)', { padrao: 60 }),
      disciplina, assunto, texto('meta', 'Meta', { dica: 'Ex.: 20 questões e leitura do art. 5º' }), edicao, sim('feito', 'Concluído'), obs,
    ],
  },
  {
    id: 'questoes', area: 'oab', nome: 'Questão', plural: 'Banco de questões', feminino: true,
    titulo: (d) => d.enunciado, detalhe: (d, b) => [nomeDisciplina(d, b), d.edicaoProva, d.dificuldade].filter(Boolean).join(' · '),
    valor: (d) => (d.noCaderno ? (d.revisada ? 'Revisada' : 'No caderno') : ''), agrupar: 'dificuldade',
    filhos: [{ colecao: 'tentativas', campo: 'questao' }],
    vazio: 'Cole aqui as questões para resolver e acompanhar o desempenho por assunto.',
    campos: [
      longo('enunciado', 'Enunciado', obrigatorio),
      ...LETRAS.map((l) => longo(`alt${l}`, `Alternativa ${l}`, obrigatorio)),
      opcao('gabarito', 'Gabarito', LETRAS, obrigatorio), ref('disciplina', 'Disciplina', 'disciplinas', obrigatorio), assunto,
      texto('banca', 'Banca', { padrao: 'FGV' }), texto('edicaoProva', 'Edição da prova'), numero('ano', 'Ano', { min: 1990, max: 2100 }),
      opcao('dificuldade', 'Dificuldade', ['Fácil', 'Média', 'Difícil']),
      longo('comentario', 'Comentário ou justificativa'), longo('fundamento', 'Fundamento legal'), texto('origem', 'Origem ou referência'),
      sim('noCaderno', 'Está no caderno de erros'),
      opcao('tipoErro', 'Tipo de dificuldade', ['Falta de conhecimento', 'Confusão entre conceitos', 'Desatenção', 'Interpretação'], { ...personalizavel, visivel: (d) => !!d.noCaderno }),
      longo('motivoErro', 'Por que errei', { visivel: (d) => !!d.noCaderno }), sim('revisada', 'Já revisei', { visivel: (d) => !!d.noCaderno }), obs,
    ],
  },
  {
    id: 'tentativas', area: 'oab', nome: 'Tentativa', plural: 'Tentativas', feminino: true,
    titulo: (d) => `${d.acertou ? 'Acertou' : 'Errou'} · marcou ${d.resposta}`, detalhe: (d) => dataCurta(d.data),
    vazio: 'Cada resposta fica registrada, sem duplicar a questão.',
    campos: [
      ref('questao', 'Questão', 'questoes', obrigatorio), data('data', 'Data', diaDeHoje),
      opcao('resposta', 'Resposta', LETRAS, obrigatorio), sim('acertou', 'Acertou'), edicao,
    ],
  },
  {
    id: 'flashcards', area: 'oab', nome: 'Flashcard', plural: 'Flashcards',
    titulo: (d) => d.frente, detalhe: (d, b) => [nomeDisciplina(d, b), d.tipo].filter(Boolean).join(' · '), valor: (d) => d.nivel ?? '', agrupar: 'nivel',
    vazio: 'Pergunta de um lado, resposta do outro. Os difíceis voltam mais vezes.',
    campos: [
      longo('frente', 'Pergunta', obrigatorio), longo('verso', 'Resposta', obrigatorio), disciplina, assunto,
      opcao('tipo', 'Tipo', ['Artigo', 'Prazo', 'Conceito', 'Súmula', 'Jurisprudência'], personalizavel),
      opcao('nivel', 'Domínio', ['Fácil', 'Médio', 'Difícil']), data('proxima', 'Próxima revisão', { padrao: hoje }),
      itens('historico', 'Histórico', [data('data', 'Data'), texto('nivel', 'Nível')], { visivel: () => false }),
    ],
  },
  {
    id: 'revisoes', area: 'oab', nome: 'Revisão', plural: 'Revisões programadas', feminino: true,
    titulo: (d) => d.titulo, detalhe: (d, b) => [dataCurta(d.data), nomeDisciplina(d, b)].filter(Boolean).join(' · '),
    valor: (d) => (d.concluida ? 'Encerrada' : `${(d.feitas ?? []).length + 1}ª`),
    ordem: (a, b) => Number(!!a.dados.concluida) - Number(!!b.dados.concluida) || (a.dados.data ?? '').localeCompare(b.dados.data ?? ''),
    vazio: 'O que precisa voltar à memória. Ao concluir, a próxima é marcada sozinha.',
    campos: [
      texto('titulo', 'O que revisar', obrigatorio), disciplina, assunto, data('data', 'Próxima revisão', diaDeHoje),
      texto('intervalos', 'Intervalos em dias', { padrao: '1, 7, 15, 30, 60', dica: 'Depois de cada revisão, a próxima vem após estes dias.' }),
      itens('feitas', 'Revisões feitas', [data('data', 'Data')], { visivel: () => false }), sim('concluida', 'Encerrada'), obs,
    ],
    validar: (d) => {
      const partes = String(d.intervalos ?? '').split(',').map((x) => Number(x.trim()))
      return d.intervalos && partes.some((n) => !Number.isInteger(n) || n < 1) ? { intervalos: 'Use números inteiros separados por vírgula.' } : ({} as Record<string, string>)
    },
  },
  {
    id: 'simulados', area: 'oab', nome: 'Simulado', plural: 'Simulados',
    titulo: (d) => d.titulo, detalhe: (d) => [dataCurta(d.data), d.origem, d.minutos && duracao(d.minutos)].filter(Boolean).join(' · '),
    valor: (d) => `${d.acertos ?? 0}/${d.questoes ?? 0}`,
    vazio: 'Vale também o que você fez em outra plataforma: basta o resultado.',
    campos: [
      texto('titulo', 'Nome', obrigatorio), opcao('tipo', 'Tipo', ['Completo', 'Parcial'], { padrao: 'Completo' }), texto('origem', 'Prova ou plataforma'),
      data('data', 'Data', diaDeHoje), edicao, numero('questoes', 'Questões', { obrigatorio: true, padrao: 80, min: 1 }), numero('acertos', 'Acertos', obrigatorio),
      numero('minutos', 'Tempo usado (min)'),
      itens('porDisciplina', 'Desempenho por disciplina', [ref('disciplina', 'Disciplina', 'disciplinas'), numero('questoes', 'Questões'), numero('acertos', 'Acertos')]), obs,
    ],
    validar: (d) => (d.acertos > d.questoes ? { acertos: 'Mais acertos do que questões.' } : ({} as Record<string, string>)),
  },
  {
    id: 'provas', area: 'oab', nome: 'Prova anterior', plural: 'Provas anteriores', feminino: true,
    titulo: (d) => d.titulo, detalhe: (d) => [d.ano, d.fase].filter(Boolean).join(' · '), valor: (d) => (d.realizada ? 'Feita' : ''), agrupar: 'fase',
    vazio: 'Provas, gabaritos e padrões de resposta por edição.',
    campos: [
      texto('titulo', 'Edição', obrigatorio), numero('ano', 'Ano', { min: 1990, max: 2100 }), fase, arquivos('anexos', 'Prova e gabarito'),
      longo('padrao', 'Padrão de resposta', { visivel: (d) => d.fase === '2ª fase' }), sim('realizada', 'Já fiz esta prova'),
      texto('resultado', 'Resultado', { visivel: (d) => !!d.realizada }), link('link', 'Link'), obs,
    ],
  },
  {
    id: 'pecas', area: 'oab', nome: 'Peça profissional', plural: '2ª fase: peças', feminino: true,
    titulo: (d) => d.nome, detalhe: (d) => [d.tipo, d.prazo].filter(Boolean).join(' · '), agrupar: 'tipo',
    filhos: [{ colecao: 'treinosPeca', campo: 'peca', soVinculo: true }],
    vazio: 'Cabimento, endereçamento, estrutura e prazo de cada peça.',
    campos: [
      texto('nome', 'Peça', obrigatorio), opcao('tipo', 'Tipo', ['Petição inicial', 'Resposta', 'Recurso', 'Ação autônoma'], personalizavel),
      longo('cabimento', 'Hipóteses de cabimento'), longo('enderecamento', 'Competência e endereçamento'),
      longo('razoes', 'Endereçamento da interposição e das razões', { visivel: (d) => d.tipo === 'Recurso' || !!d.razoes }),
      longo('estrutura', 'Estrutura'), longo('fundamentos', 'Fundamentos legais'), texto('prazo', 'Prazo'), longo('requisitos', 'Requisitos'),
      longo('pedidos', 'Tutelas e pedidos'), longo('comparacao', 'Diferenças para peças parecidas'), arquivos('anexos', 'Modelos e esquemas'), obs,
    ],
  },
  {
    id: 'treinosPeca', area: 'oab', nome: 'Treino de 2ª fase', plural: '2ª fase: treinos',
    titulo: (d) => d.titulo, detalhe: (d) => [dataCurta(d.data), d.tipo, d.minutos && duracao(d.minutos)].filter(Boolean).join(' · '),
    valor: (d) => (typeof d.pontos === 'number' ? `${fmt(d.pontos)}/${fmt(d.maximo ?? 0)}` : ''), agrupar: 'tipo',
    vazio: 'Peças escritas, discursivas e treinos de identificação, com nota.',
    campos: [
      texto('titulo', 'Título', obrigatorio), opcao('tipo', 'Tipo', ['Peça completa', 'Discursiva', 'Identificação da peça'], { padrao: 'Peça completa' }),
      ref('peca', 'Peça', 'pecas'), data('data', 'Data', diaDeHoje), edicao, longo('enunciado', 'Enunciado'), longo('texto', 'Minha resposta'),
      numero('minutos', 'Tempo (min)'), numero('pontos', 'Pontos'), numero('maximo', 'Pontuação máxima', { padrao: 5 }), longo('erros', 'Erros e melhorias'), arquivos('anexos', 'Arquivos'),
    ],
    validar: (d) => (typeof d.pontos === 'number' && d.pontos > (d.maximo ?? Infinity) ? { pontos: 'Passa da pontuação máxima.' } : ({} as Record<string, string>)),
  },
  {
    id: 'materiaisOab', area: 'oab', nome: 'Material da OAB', plural: 'Biblioteca da OAB',
    titulo: (d) => d.titulo, detalhe: (d, b) => [d.tipo, nomeDisciplina(d, b), d.fase].filter(Boolean).join(' · '), agrupar: 'tipo',
    vazio: 'PDFs, resumos, mapas mentais e links da preparação.',
    campos: [
      texto('titulo', 'Título', obrigatorio), opcao('tipo', 'Tipo', ['PDF', 'Resumo', 'Mapa mental', 'Legislação', 'Jurisprudência', 'Curso', 'Anotação', 'Prova', 'Link'], personalizavel),
      fase, disciplina, assunto, arquivos('anexos', 'Arquivos'), link('link', 'Link'), longo('texto', 'Texto'), obs,
    ],
  },
]
