import { achar } from '../dados/tipos'
import { dataCurta, dinheiro, relativo } from '../regras/formato'
import {
  arquivos, data, diaDeHoje, imagem, itens, link, lista, longo, nota, numero, obrigatorio, obs, opcao, personalizavel,
  PRIORIDADES, ref, sim, texto, valor,
} from './campos'
import { CATEGORIAS_VIAGEM } from './financeiro'
import { NOMES_DAS_AREAS } from './organizacao'
import type { Colecao } from './tipos'

const linha = (...partes: unknown[]) => partes.filter(Boolean).join(' · ')

export const viagens: Colecao[] = [
  {
    id: 'viagens', area: 'viagens', nome: 'Viagem', plural: 'Viagens', feminino: true, protegida: false,
    titulo: (d) => d.destino,
    detalhe: (d) => linha([d.cidade, d.pais].filter(Boolean).join(', '), dataCurta(d.ida)),
    valor: (d) => (d.ida && d.status === 'Planejada' ? relativo(d.ida) : ''),
    agrupar: 'status',
    filhos: [
      { colecao: 'memorias', campo: 'viagem' }, { colecao: 'despesas', campo: 'viagem', soVinculo: true },
      { colecao: 'compras', campo: 'viagem', soVinculo: true }, { colecao: 'tarefas', campo: 'viagem', soVinculo: true },
    ],
    vazio: 'A próxima viagem começa como um rascunho.',
    campos: [
      texto('destino', 'Destino', obrigatorio), texto('cidade', 'Cidade'), texto('pais', 'País'),
      opcao('status', 'Status', ['Planejada', 'Em andamento', 'Concluída'], { padrao: 'Planejada' }),
      data('ida', 'Ida'), data('volta', 'Volta'),
      itens('orcamento', 'Orçamento previsto', [opcao('categoria', 'Categoria', CATEGORIAS_VIAGEM, obrigatorio), valor('valor', 'Valor')]),
      longo('hospedagem', 'Hospedagem'), longo('transporte', 'Transporte'), longo('roteiro', 'Roteiro'),
      lista('lugares', 'Lugares que quero visitar'), longo('reservas', 'Reservas'), arquivos('documentos', 'Documentos'), obs,
    ],
    validar: (d): Record<string, string> => (d.ida && d.volta && d.volta < d.ida ? { volta: 'A volta precisa ser depois da ida.' } : {}),
  },
  {
    id: 'memorias', area: 'viagens', nome: 'Memória', plural: 'Memórias', feminino: true,
    titulo: (d) => d.titulo,
    detalhe: (d, b) => linha(dataCurta(d.data), d.lugar, achar(b, 'viagens', d.viagem)?.dados.destino),
    valor: (d) => (d.nota ? '★'.repeat(d.nota) : ''),
    vazio: 'Fotos, relatos e as pessoas que estavam lá.',
    campos: [
      texto('titulo', 'Título', obrigatorio), ref('viagem', 'Viagem', 'viagens'), data('data', 'Data', diaDeHoje), texto('lugar', 'Lugar'),
      longo('relato', 'Relato'), arquivos('fotos', 'Fotos e vídeos'), nota('nota', 'Avaliação'), texto('pessoas', 'Quem estava'),
    ],
  },
]

export const vidaPessoal: Colecao[] = [
  {
    id: 'datas', area: 'vida', nome: 'Data especial', plural: 'Datas especiais', feminino: true,
    titulo: (d) => d.nome,
    detalhe: (d) => linha(dataCurta(d.data), d.tipo),
    agrupar: 'tipo',
    filhos: [{ colecao: 'presentes', campo: 'ocasiao', soVinculo: true }],
    vazio: 'Aniversários e comemorações. Voltam todo ano na Agenda.',
    campos: [
      texto('nome', 'Ocasião', obrigatorio), data('data', 'Data', diaDeHoje),
      opcao('tipo', 'Tipo', ['Aniversário', 'Comemoração', 'Relacionamento', 'Casamento', 'Formatura', 'Família', 'Acadêmica'], personalizavel),
      sim('anual', 'Repete todo ano', { padrao: true }), texto('pessoas', 'Pessoas'), longo('descricao', 'Descrição'),
      longo('ideias', 'Ideias de presente'), longo('registro', 'Como foi a comemoração'), arquivos('fotos', 'Fotos'), obs,
    ],
  },
  {
    id: 'desejos', area: 'vida', nome: 'Desejo', plural: 'Lista de desejos',
    titulo: (d) => d.nome,
    detalhe: (d) => linha(d.categoria, d.prioridade),
    valor: (d) => (d.preco ? dinheiro(d.preco) : ''),
    agrupar: 'status',
    ordem: (a, b) =>
      PRIORIDADES.indexOf(a.dados.prioridade) - PRIORIDADES.indexOf(b.dados.prioridade) || (a.dados.preco ?? 0) - (b.dados.preco ?? 0),
    vazio: 'O que você quer, quanto custa e o quanto importa.',
    campos: [
      texto('nome', 'Nome', obrigatorio), imagem('foto', 'Foto'), valor('preco', 'Preço'), link('link', 'Link'),
      opcao('categoria', 'Categoria', ['Roupas', 'Beleza', 'Livros', 'Eletrônicos', 'Casa', 'Decoração', 'Viagens'], personalizavel),
      opcao('prioridade', 'Prioridade', PRIORIDADES, { padrao: 'Média' }), valor('guardar', 'Quanto quero guardar'),
      opcao('status', 'Status', ['Quero comprar', 'Planejando', 'Comprado', 'Desistido'], { padrao: 'Quero comprar' }), obs,
    ],
  },
  {
    id: 'presentes', area: 'vida', nome: 'Presente', plural: 'Presentes',
    titulo: (d) => d.ideia,
    detalhe: (d, b) => linha(d.pessoa, achar(b, 'datas', d.ocasiao)?.dados.nome),
    valor: (d) => (d.preco ? dinheiro(d.preco) : ''),
    agrupar: 'status',
    vazio: 'Ideias guardadas por pessoa, para não decidir na véspera.',
    campos: [
      texto('pessoa', 'Para quem', obrigatorio), texto('ideia', 'Ideia de presente', obrigatorio), ref('ocasiao', 'Data especial', 'datas'),
      link('link', 'Link'), valor('preco', 'Preço'), opcao('status', 'Status', ['Ideia', 'Comprar', 'Comprado', 'Entregue'], { padrao: 'Ideia' }), obs,
    ],
  },
  {
    id: 'acontecimentos', area: 'vida', nome: 'Acontecimento', plural: 'Acontecimentos do ano',
    titulo: (d) => d.titulo,
    detalhe: (d) => dataCurta(d.data),
    vazio: 'Marcos que merecem estar na retrospectiva.',
    campos: [texto('titulo', 'O que aconteceu', obrigatorio), data('data', 'Data', diaDeHoje), longo('texto', 'Conte mais'), arquivos('fotos', 'Fotos')],
  },
]

export const META_MANUAL = 'Atualização manual'
export const META_TELA = 'Média diária de tela (min)'
export const FONTES_DE_META = [
  META_MANUAL, 'Treinos', 'Livros lidos', 'Páginas lidas', 'Filmes assistidos', 'Dinheiro guardado', 'Horas de estudo',
  'Horas de estudo da OAB', 'Questões da OAB', 'Etapas do TCC', 'Hábitos cumpridos', 'Projetos concluídos', META_TELA,
] as const

export const projetos: Colecao[] = [
  {
    id: 'projetos', area: 'projetos', nome: 'Projeto', plural: 'Projetos',
    titulo: (d) => d.nome,
    detalhe: (d) => linha(d.status, d.prazo && `até ${dataCurta(d.prazo)}`),
    valor: (d) => {
      const e: { feito?: boolean }[] = d.etapas ?? []
      return e.length ? `${e.filter((x) => x.feito).length}/${e.length}` : ''
    },
    agrupar: 'status',
    filhos: [{ colecao: 'tarefas', campo: 'projeto', soVinculo: true }],
    vazio: 'Festa, reforma, curso, plano. O que não cabe nas outras áreas.',
    campos: [
      texto('nome', 'Nome', obrigatorio), longo('objetivo', 'Objetivo'), longo('descricao', 'Descrição'),
      opcao('status', 'Status', ['Planejado', 'Em andamento', 'Pausado', 'Concluído'], { padrao: 'Planejado' }),
      data('inicio', 'Início'), data('prazo', 'Prazo'), data('conclusao', 'Concluído em', { visivel: (d) => d.status === 'Concluído', obrigatorio: true }),
      lista('etapas', 'Etapas'), longo('ideias', 'Ideias'), longo('referencias', 'Referências'), arquivos('anexos', 'Arquivos'), obs,
    ],
  },
  {
    id: 'metas', area: 'projetos', nome: 'Meta', plural: 'Metas gerais', feminino: true,
    titulo: (d) => d.nome,
    detalhe: (d) => linha(d.periodo, d.area),
    agrupar: 'periodo',
    vazio: 'Escolha de onde vem o progresso e ele se atualiza sozinho.',
    campos: [
      texto('nome', 'Meta', obrigatorio),
      opcao('fonte', 'De onde vem o progresso', FONTES_DE_META, { padrao: META_MANUAL, obrigatorio: true }),
      opcao('periodo', 'Período', ['Diária', 'Semanal', 'Mensal', 'Anual', 'Personalizada'], { padrao: 'Anual', obrigatorio: true }),
      data('inicio', 'Começa em', { ...diaDeHoje, visivel: (d) => d.periodo === 'Personalizada' }),
      data('prazo', 'Prazo', { obrigatorio: true, visivel: (d) => d.periodo === 'Personalizada' }),
      numero('alvo', 'Quantidade desejada', { obrigatorio: true, min: 1, dica: 'Para dinheiro, use reais. Para tela, o máximo por dia.' }),
      numero('atual', 'Progresso atual', { padrao: 0, visivel: (d) => d.fonte === META_MANUAL }),
      opcao('area', 'Área', NOMES_DAS_AREAS), longo('descricao', 'Descrição'),
    ],
  },
]
