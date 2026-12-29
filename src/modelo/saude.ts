import { achar, listar } from '../dados/tipos'
import { anoDe, hoje } from '../regras/datas'
import { dataCurta, duracao, numero as fmt } from '../regras/formato'
import { data, diaDeHoje, hora, itens, numero, obrigatorio, obs, opcao, personalizavel, ref, sim, texto } from './campos'
import type { Campo, Colecao } from './tipos'

const nutrientes: Campo[] = [
  numero('qtd', 'Quantidade', { padrao: 1 }),
  opcao('un', 'Unidade', ['g', 'ml', 'unidade', 'fatia', 'colher', 'xícara', 'porção'], { ...personalizavel, padrao: 'porção' }),
  numero('kcal', 'Calorias (kcal)'),
  numero('proteinas', 'Proteínas (g)'),
  numero('carboidratos', 'Carboidratos (g)'),
  numero('gorduras', 'Gorduras (g)'),
  numero('fibras', 'Fibras (g)'),
]
export const REFEICOES = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Pré-treino', 'Jantar', 'Ceia'] as const

const somaKcal = (d: { itens?: { kcal?: number }[] }) => (d.itens ?? []).reduce((s, i) => s + (i.kcal ?? 0), 0)

/** Impede dois registros com o mesmo valor em `campo` (ex.: duas noites no mesmo dia). */
const unico = (colecao: string, campo: string, mensagem: string): NonNullable<Colecao['validar']> =>
  (d, b, id): Record<string, string> =>
    listar(b, colecao).some((r) => r.id !== id && r.dados[campo] === d[campo]) ? { [campo]: mensagem } : {}
const UM_POR_DIA = 'Este dia já tem registro. Edite o que existe.'

export const saude: Colecao[] = [
  {
    id: 'treinos', area: 'saude', nome: 'Treino', plural: 'Treinos',
    titulo: (d) => d.modalidade,
    detalhe: (d) => [dataCurta(d.data), d.intensidade].filter(Boolean).join(' · '),
    valor: (d) => (d.minutos ? duracao(d.minutos) : ''),
    agrupar: 'modalidade',
    vazio: 'Cada treino conta para a meta do ano.',
    campos: [
      data('data', 'Data', diaDeHoje),
      opcao('modalidade', 'Modalidade', ['Funcional', 'Musculação', 'Corrida', 'Caminhada', 'Bicicleta'], { ...personalizavel, obrigatorio: true }),
      numero('minutos', 'Duração (min)', { max: 1440 }),
      numero('calorias', 'Calorias aproximadas'),
      opcao('intensidade', 'Intensidade', ['Leve', 'Moderada', 'Intensa']),
      obs,
    ],
  },
  {
    id: 'refeicoes', area: 'saude', nome: 'Refeição', plural: 'Refeições', feminino: true,
    titulo: (d) => d.refeicao,
    detalhe: (d) => [dataCurta(d.data), (d.itens ?? []).map((i: { nome?: string }) => i.nome).join(', ')].filter(Boolean).join(' · '),
    valor: (d) => (d.livre ? 'Livre' : `${fmt(somaKcal(d))} kcal`),
    agrupar: 'refeicao',
    vazio: 'O que você comeu hoje. Os totais do dia são somados sozinhos.',
    campos: [
      data('data', 'Data', diaDeHoje),
      opcao('refeicao', 'Refeição', REFEICOES, obrigatorio),
      itens('itens', 'Alimentos', [texto('nome', 'Alimento', obrigatorio), ...nutrientes], { modelo: 'alimentos' }),
      sim('livre', 'Refeição livre'),
      numero('fome', 'Fome antes (1 a 5)', { min: 1, max: 5 }),
      numero('saciedade', 'Saciedade depois (1 a 5)', { min: 1, max: 5 }),
      obs,
    ],
  },
  {
    id: 'alimentos', area: 'saude', nome: 'Alimento favorito', plural: 'Alimentos favoritos',
    titulo: (d) => d.nome,
    detalhe: (d) => `${fmt(d.qtd ?? 1)} ${d.un ?? ''}`,
    valor: (d) => (d.kcal ? `${fmt(d.kcal)} kcal` : ''),
    ordem: (a, b) => a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'),
    vazio: 'Cadastre uma vez com os valores do rótulo e reaproveite nas refeições.',
    campos: [texto('nome', 'Alimento', obrigatorio), ...nutrientes],
  },
  {
    id: 'agua', area: 'saude', nome: 'Água', plural: 'Hidratação', feminino: true,
    titulo: (d) => `${fmt(d.ml ?? 0)} ml`,
    detalhe: (d) => dataCurta(d.data),
    vazio: 'Um toque para cada copo.',
    campos: [data('data', 'Data', diaDeHoje), numero('ml', 'Quantidade (ml)', { obrigatorio: true, padrao: 500, min: 1, max: 5000 })],
  },
  {
    id: 'sono', area: 'saude', nome: 'Noite de sono', plural: 'Sono', feminino: true,
    titulo: (d) => dataCurta(d.data),
    detalhe: (d) => [`${d.dormiu} às ${d.acordou}`, d.qualidade].filter(Boolean).join(' · '),
    vazio: 'Que horas dormiu, que horas acordou e como se sentiu.',
    campos: [
      data('data', 'Dia em que acordou', diaDeHoje),
      hora('dormiu', 'Dormiu às', obrigatorio),
      hora('acordou', 'Acordou às', obrigatorio),
      numero('cochilo', 'Cochilos no dia (min)', { max: 1440 }),
      opcao('qualidade', 'Qualidade', ['Ótima', 'Boa', 'Regular', 'Ruim']),
      opcao('disposicao', 'Disposição ao acordar', ['Alta', 'Média', 'Baixa']),
      obs,
    ],
    validar: unico('sono', 'data', UM_POR_DIA),
  },
  {
    id: 'tela', area: 'saude', nome: 'Tempo de tela', plural: 'Tempo de tela',
    titulo: (d) => dataCurta(d.data),
    detalhe: (d) => d.apps ?? '',
    valor: (d) => duracao(d.minutos ?? 0),
    vazio: 'Copie o total de Ajustes › Tempo de Uso do iPhone.',
    campos: [
      data('data', 'Data', diaDeHoje),
      numero('minutos', 'Tempo total (min)', { obrigatorio: true, max: 1440 }),
      texto('apps', 'Aplicativos mais usados'),
    ],
    validar: unico('tela', 'data', UM_POR_DIA),
  },
  {
    id: 'habitos', area: 'saude', nome: 'Hábito', plural: 'Hábitos',
    titulo: (d) => d.nome,
    detalhe: (d) => (d.frequencia === 'Semanal' ? `${d.vezes ?? 1}x por semana` : 'Todo dia'),
    valor: (d) => (d.arquivado ? 'Arquivado' : ''),
    filhos: [{ colecao: 'marcas', campo: 'habito' }],
    vazio: 'Ler, beber água, dormir no horário. Marque no painel, todo dia.',
    campos: [
      texto('nome', 'Hábito', obrigatorio),
      opcao('frequencia', 'Frequência', ['Diária', 'Semanal'], { padrao: 'Diária' }),
      numero('vezes', 'Vezes por semana', { min: 1, max: 7, padrao: 3, visivel: (d) => d.frequencia === 'Semanal' }),
      data('inicio', 'Desde', diaDeHoje),
      sim('arquivado', 'Arquivado'),
      obs,
    ],
  },
  {
    id: 'marcas', area: 'saude', nome: 'Hábito cumprido', plural: 'Hábitos cumpridos',
    titulo: (d, b) => achar(b, 'habitos', d.habito)?.dados.nome ?? 'Hábito',
    detalhe: (d) => dataCurta(d.data),
    vazio: 'As marcações aparecem aqui.',
    campos: [ref('habito', 'Hábito', 'habitos', obrigatorio), data('data', 'Data', diaDeHoje)],
  },
  {
    id: 'peso', area: 'saude', nome: 'Peso', plural: 'Peso corporal',
    titulo: (d) => `${fmt(d.kg ?? 0)} kg`,
    detalhe: (d) => dataCurta(d.data),
    vazio: 'Opcional. Registre só se fizer sentido para você.',
    campos: [data('data', 'Data', diaDeHoje), numero('kg', 'Peso (kg)', { obrigatorio: true, min: 1, max: 500 })],
  },
  {
    id: 'metasSaude', area: 'saude', nome: 'Meta de saúde', plural: 'Metas de saúde por ano', feminino: true,
    titulo: (d) => String(d.ano),
    detalhe: (d) => `${d.treinos ?? 0} treinos`,
    vazio: 'Sem ajuste, valem 200 treinos no ano e 2 litros de água por dia.',
    campos: [
      numero('ano', 'Ano', { obrigatorio: true, min: 2000, max: 2100, padrao: () => anoDe(hoje()) }),
      numero('treinos', 'Treinos no ano', { padrao: 200, min: 1 }),
      numero('agua', 'Água por dia (ml)', { padrao: 2000, min: 1 }),
      numero('sono', 'Sono por noite (horas)', { padrao: 8, max: 24 }),
      numero('tela', 'Tempo de tela máximo (min por dia)'),
      numero('kcal', 'Calorias por dia'),
      numero('proteinas', 'Proteínas por dia (g)'),
      numero('carboidratos', 'Carboidratos por dia (g)'),
      numero('gorduras', 'Gorduras por dia (g)'),
      numero('fibras', 'Fibras por dia (g)'),
    ],
    validar: unico('metasSaude', 'ano', 'Este ano já tem metas. Edite as que existem.'),
  },
]
