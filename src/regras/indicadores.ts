import { listar, type Banco } from '../dados/tipos'
import { eventos } from './agenda'
import { type Dia, diasEntre, hoje, mesDe, somarDias } from './datas'
import { dataDaProva, edicaoAtual } from './estudos'
import { dinheiro, plural, relativo } from './formato'
import { saldoTotal } from './financeiro'
import { progressoTreinos } from './saude'

const abertas = (b: Banco) => listar(b, 'tarefas').filter((t) => t.dados.status !== 'Concluída' && t.dados.status !== 'Cancelada')

/** O número que cada área mostra no índice, no lugar do número da página. */
export function indicador(b: Banco, area: string, ref: Dia = hoje()): string {
  switch (area) {
    case 'organizacao': {
      const n = abertas(b).length
      return n ? plural(n, 'tarefa aberta', 'tarefas abertas') : 'em dia'
    }
    case 'academico': {
      const proxima = eventos(b, ref, somarDias(ref, 60), ref).find((e) => (e.colecao === 'avaliacoes' || e.colecao === 'tccEtapas') && !e.concluido)
      return proxima ? `entrega ${relativo(proxima.data, ref)}` : ''
    }
    case 'oab': {
      const e = edicaoAtual(b)
      const dia = e && dataDaProva(e)
      return !dia ? '' : dia < ref ? 'prova feita' : dia === ref ? 'é hoje' : `faltam ${plural(diasEntre(ref, dia), 'dia', 'dias')}`
    }
    case 'saude': {
      const t = progressoTreinos(b, ref)
      return `${t.feitos} de ${t.meta} treinos`
    }
    case 'cultura': {
      const lendo = listar(b, 'livros').filter((l) => l.dados.status === 'Lendo')
      return lendo.length === 1 ? lendo[0].dados.titulo : lendo.length ? `${lendo.length} livros abertos` : ''
    }
    case 'financeiro':
      return listar(b, 'contas').length ? dinheiro(saldoTotal(b, ref)) : ''
    case 'escrita': {
      const n = listar(b, 'capitulos').filter((c) => c.dados.status === 'Em escrita').length
      const obras = listar(b, 'obras').length
      return n ? plural(n, 'capítulo em escrita', 'capítulos em escrita') : obras ? plural(obras, 'livro', 'livros') : ''
    }
    case 'espiritualidade': {
      const n = new Set(listar(b, 'diario').filter((d) => mesDe(d.dados.data) === mesDe(ref)).map((d) => d.dados.data)).size
      return n ? plural(n, 'dia no mês', 'dias no mês') : ''
    }
    case 'viagens': {
      const v = listar(b, 'viagens').filter((x) => x.dados.ida >= ref).sort((x, y) => x.dados.ida.localeCompare(y.dados.ida))[0]
      return v ? `${v.dados.destino} ${relativo(v.dados.ida, ref)}` : ''
    }
    case 'vida': {
      const d = eventos(b, ref, somarDias(ref, 45), ref).find((e) => e.colecao === 'datas')
      return d ? `${d.titulo} ${relativo(d.data, ref)}` : ''
    }
    case 'projetos': {
      const n = listar(b, 'projetos').filter((p) => p.dados.status === 'Em andamento').length
      return n ? plural(n, 'projeto ativo', 'projetos ativos') : ''
    }
    default: return ''
  }
}
