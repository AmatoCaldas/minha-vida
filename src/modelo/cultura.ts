import type { Dados } from '../dados/tipos'
import { porcento } from '../regras/formato'
import { data, imagem, longo, nota, numero, obrigatorio, opcao, personalizavel, sim, texto } from './campos'
import type { Colecao } from './tipos'

const estrelas = (n?: number) => (n ? '★'.repeat(Math.round(n)) : '')
const jaViu = (d: Dados) => d.status === 'Assistido' || d.status === 'Quero rever'

export const cultura: Colecao[] = [
  {
    id: 'livros', area: 'cultura', nome: 'Livro', plural: 'Biblioteca',
    titulo: (d) => d.titulo,
    detalhe: (d) => d.autor ?? '',
    valor: (d) => (d.status === 'Lendo' && d.paginas ? porcento(Math.min(1, (d.paginaAtual ?? 0) / d.paginas)) : estrelas(d.nota)),
    capa: 'capa', agrupar: 'status',
    vazio: 'Sua estante: o que está lendo, o que já leu e o que quer ler.',
    campos: [
      texto('titulo', 'Título', obrigatorio),
      texto('autor', 'Autor(a)'),
      imagem('capa', 'Capa'),
      opcao('status', 'Situação', ['Lendo', 'Quero ler', 'Lido', 'Quero comprar', 'Abandonado'], { padrao: 'Quero ler' }),
      sim('favorito', 'Favorito'),
      numero('paginas', 'Páginas', { max: 20000 }),
      numero('paginaAtual', 'Página atual', { visivel: (d) => d.status === 'Lendo' || d.status === 'Abandonado' }),
      data('inicio', 'Começou em'),
      data('termino', 'Terminou em', { visivel: (d) => d.status === 'Lido' }),
      nota('nota', 'Nota'),
      texto('genero', 'Gênero'),
      texto('editora', 'Editora'),
      numero('ano', 'Ano de publicação', { max: 2100 }),
      longo('resenha', 'Resenha'),
      longo('comentarios', 'Comentários'),
      longo('trechos', 'Trechos e frases favoritas'),
    ],
    validar: (d) => ({
      ...(d.inicio && d.termino && d.termino < d.inicio ? { termino: 'Terminou antes de começar.' } : {}),
      ...(d.status === 'Lido' && !d.termino ? { termino: 'Informe quando terminou: é o que coloca o livro na estatística do ano.' } : {}),
      ...(d.paginas && d.paginaAtual > d.paginas ? { paginaAtual: 'Passa do total de páginas.' } : {}),
    }),
  },
  {
    id: 'filmes', area: 'cultura', nome: 'Filme', plural: 'Filmes',
    titulo: (d) => d.titulo,
    detalhe: (d) => [d.diretor, d.ano].filter(Boolean).join(' · '),
    valor: (d) => estrelas(d.nota),
    capa: 'poster', agrupar: 'status',
    vazio: 'Um diário do que você assistiu, no cinema ou em casa.',
    campos: [
      texto('titulo', 'Título', obrigatorio),
      imagem('poster', 'Pôster'),
      opcao('status', 'Situação', ['Quero assistir', 'Assistido', 'Quero rever', 'Quero comprar'], { padrao: 'Assistido' }),
      sim('favorito', 'Favorito'),
      data('data', 'Assistiu em', { visivel: jaViu }),
      opcao('local', 'Onde', ['Cinema', 'Casa'], { visivel: jaViu }),
      nota('nota', 'Nota'),
      numero('ano', 'Ano', { max: 2100 }),
      texto('diretor', 'Direção'),
      opcao('genero', 'Gênero', ['Drama', 'Comédia', 'Romance', 'Suspense', 'Terror', 'Ação', 'Ficção científica', 'Fantasia', 'Animação', 'Documentário'], personalizavel),
      longo('resenha', 'Resenha'),
      longo('comentarios', 'Comentários'),
      longo('cenas', 'Cenas e frases favoritas'),
    ],
    validar: (d): Record<string, string> =>
      d.status === 'Assistido' && !d.data ? { data: 'Informe o dia: é o que coloca o filme na estatística.' } : {},
  },
]
