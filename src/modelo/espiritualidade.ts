import type { Dados } from '../dados/tipos'
import { dataCurta } from '../regras/formato'
import { data, diaDeHoje, lista, longo, obrigatorio, obs, sim, texto } from './campos'
import type { Colecao } from './tipos'

const passagem = (d: Dados) =>
  [d.livro, d.capitulo].filter(Boolean).join(' ') + (d.capitulo && d.versiculos ? `:${d.versiculos}` : '')

export const espiritualidade: Colecao[] = [
  {
    id: 'diario', area: 'espiritualidade', nome: 'Registro do diário', plural: 'Diário espiritual',
    titulo: (d) => passagem(d) || 'Reflexão',
    detalhe: (d) => dataCurta(d.data),
    valor: (d) => (d.favorito ? '♥' : ''),
    vazio: 'A passagem do dia, o que entendeu dela e sua oração.',
    campos: [
      data('data', 'Data', diaDeHoje), texto('livro', 'Livro bíblico'), texto('capitulo', 'Capítulo'), texto('versiculos', 'Versículos'),
      longo('passagem', 'Passagem principal'), sim('favorito', 'Versículo favorito'),
      longo('compreensao', 'Compreensão do texto'), longo('aplicacao', 'Aplicação na vida'), longo('reflexoes', 'Reflexões'),
      longo('oracoes', 'Orações e pedidos'), longo('gratidao', 'Agradecimentos'), longo('anotacoes', 'Anotações'),
    ],
  },
  {
    id: 'planosLeitura', area: 'espiritualidade', nome: 'Plano de leitura', plural: 'Planos de leitura',
    titulo: (d) => d.nome,
    detalhe: (d) => [dataCurta(d.inicio), dataCurta(d.fim)].filter(Boolean).join(' a '),
    valor: (d) => {
      const c: { feito?: boolean }[] = d.capitulos ?? []
      return c.length ? `${c.filter((x) => x.feito).length}/${c.length}` : ''
    },
    vazio: 'Escolha os capítulos, defina uma data e vá marcando.',
    campos: [
      texto('nome', 'Nome do plano', obrigatorio), data('inicio', 'Início', diaDeHoje), data('fim', 'Terminar até'),
      lista('capitulos', 'Capítulos', { dica: 'Escreva “João 1-21” para criar os 21 capítulos de uma vez.' }), obs,
    ],
    validar: (d): Record<string, string> => (d.fim && d.fim < d.inicio ? { fim: 'Precisa ser depois do início.' } : {}),
  },
]
