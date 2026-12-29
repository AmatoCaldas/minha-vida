import { achar } from '../dados/tipos'
import { arquivos, data, itens, link, longo, numero, obrigatorio, opcao, personalizavel, ref, refs, texto } from './campos'
import type { Colecao } from './tipos'

const obra = ref('obra', 'Livro', 'obras', obrigatorio)
export const contarPalavras = (t: unknown): number => String(t ?? '').trim().split(/\s+/).filter(Boolean).length

export const escrita: Colecao[] = [
  {
    id: 'obras', area: 'escrita', nome: 'Livro em escrita', plural: 'Livros em escrita',
    titulo: (d) => d.titulo,
    detalhe: (d) => [d.genero, d.epoca].filter(Boolean).join(' · '),
    valor: (d) => d.status ?? '',
    filhos: [
      { colecao: 'capitulos', campo: 'obra' }, { colecao: 'personagens', campo: 'obra' },
      { colecao: 'ideias', campo: 'obra' }, { colecao: 'universo', campo: 'obra' },
    ],
    vazio: 'Cada livro que você está escrevendo ganha uma página só dele.',
    campos: [
      texto('titulo', 'Título', obrigatorio),
      opcao('status', 'Status', ['Ideia', 'Planejamento', 'Em escrita', 'Em revisão', 'Concluído', 'Pausado'], { padrao: 'Planejamento' }),
      texto('genero', 'Gênero'), longo('sinopse', 'Sinopse'), longo('ideia', 'Ideia central'),
      texto('epoca', 'Época'), texto('local', 'Local'), longo('linhaTemporal', 'Linha temporal'), longo('temas', 'Temas'),
      numero('capitulosPrevistos', 'Capítulos previstos'),
    ],
  },
  {
    id: 'capitulos', area: 'escrita', nome: 'Capítulo', plural: 'Capítulos',
    titulo: (d) => `${d.numero ? `${d.numero}. ` : ''}${d.titulo}`,
    detalhe: (d, b) => [achar(b, 'obras', d.obra)?.dados.titulo, d.status].filter(Boolean).join(' · '),
    valor: (d) => (contarPalavras(d.texto) ? `${contarPalavras(d.texto)} pal.` : ''),
    agrupar: 'status',
    ordem: (a, b) => (a.dados.numero ?? 9999) - (b.dados.numero ?? 9999),
    vazio: 'Do plano ao texto final, um capítulo por vez.',
    campos: [
      obra, numero('numero', 'Número', { max: 999, dica: 'Define a ordem dos capítulos.' }), texto('titulo', 'Título', obrigatorio),
      opcao('status', 'Status', ['Planejado', 'Em escrita', 'Em revisão', 'Concluído'], { padrao: 'Planejado' }),
      longo('resumo', 'Resumo'), longo('cenas', 'Cenas'),
      refs('personagens', 'Personagens', 'personagens', { refFiltro: { campo: 'obra', igual: 'obra' } }),
      longo('texto', 'Texto'), link('link', 'Documento externo'), longo('notas', 'Notas'),
    ],
  },
  {
    id: 'personagens', area: 'escrita', nome: 'Personagem', plural: 'Personagens',
    titulo: (d) => d.nome,
    detalhe: (d, b) => [achar(b, 'obras', d.obra)?.dados.titulo, d.idade && `${d.idade} anos`].filter(Boolean).join(' · '),
    ordem: (a, b) => a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'),
    vazio: 'Quem vive na história, com passado, desejos e segredos.',
    campos: [
      obra, texto('nome', 'Nome', obrigatorio), numero('idade', 'Idade'), texto('nascimento', 'Data de nascimento'),
      longo('aparencia', 'Aparência'), longo('personalidade', 'Personalidade'), longo('passado', 'Passado'), longo('familia', 'Família'),
      itens('relacoes', 'Relações', [ref('personagem', 'Personagem', 'personagens'), texto('relacao', 'Relação')]),
      longo('objetivos', 'Objetivos e conflitos'), longo('caracteristicas', 'Características'), longo('segredos', 'Segredos'),
      longo('evolucao', 'Evolução na história'), arquivos('referencias', 'Referências visuais'),
    ],
  },
  {
    id: 'ideias', area: 'escrita', nome: 'Ideia', plural: 'Banco de ideias', feminino: true,
    titulo: (d) => d.texto,
    detalhe: (d, b) => [d.categoria, achar(b, 'obras', d.obra)?.dados.titulo].filter(Boolean).join(' · '),
    agrupar: 'categoria',
    vazio: 'Uma frase, uma cena, um final. Anote antes que escape.',
    campos: [
      longo('texto', 'Ideia', obrigatorio),
      opcao('categoria', 'Tipo', ['Cena', 'Diálogo', 'Frase', 'Reviravolta', 'Personagem', 'Final', 'Inspiração', 'Pesquisa'], personalizavel),
      ref('obra', 'Livro', 'obras'),
    ],
  },
  {
    id: 'universo', area: 'escrita', nome: 'Nota do universo', plural: 'Universo e continuidade', feminino: true,
    titulo: (d) => d.titulo,
    detalhe: (d) => [d.quando, d.tipo].filter(Boolean).join(' · '),
    agrupar: 'tipo',
    ordem: (a, b) => (a.dados.ordem || '9999').localeCompare(b.dados.ordem || '9999'),
    vazio: 'Datas, costumes, lugares e famílias, para a história não se contradizer.',
    campos: [
      obra, texto('titulo', 'Título', obrigatorio),
      opcao('tipo', 'Tipo', ['Linha do tempo', 'Costume', 'Vestimenta', 'Contexto', 'Lugar', 'Árvore genealógica', 'Informação histórica'], personalizavel),
      texto('quando', 'Quando', { dica: 'Como aparece na história. Ex.: inverno de 1888' }),
      data('ordem', 'Data para ordenar'), longo('texto', 'Texto'), arquivos('anexos', 'Imagens'),
    ],
  },
]
