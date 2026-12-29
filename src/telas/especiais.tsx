import { ajustar, salvar, salvarVarios } from '../dados/loja'
import { listar, type Banco, type Registro } from '../dados/tipos'
import { DISCIPLINAS_SUGERIDAS } from '../modelo/oab'
import { hoje, intervalo, mesDe, somarDias } from '../regras/datas'
import { concluirRevisao, foiEstudado, mediaDaMateria, programaDaMateria } from '../regras/estudos'
import { contasDaViagem, fatura, faturas, limiteDisponivel, saldoConta, saldoReserva } from '../regras/financeiro'
import { dataCurta, dinheiro, duracao, nomeDoMes, numero, plural, porcento } from '../regras/formato'
import { progressoMeta } from '../regras/metas'
import { minutosDeSono, NUTRIENTES, situacaoHabito } from '../regras/saude'
import { Numeros, Progresso, Secao, tentar } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { ir } from '../rotas'

const fracao = (a: number, b: number) => (b ? a / b : 0)

/** Bloco próprio de cada tipo de registro, no topo da ficha. */
export function Especial({ r, banco }: { r: Registro; banco: Banco }) {
  const d = r.dados
  switch (r.colecao) {
    case 'tarefas': return d.status === 'Concluída' ? null : (
      <div className="linha-botoes" style={{ marginTop: 0 }}>
        <button className="botao leve-b" onClick={() => tentar(() => ajustar(r, { prazo: somarDias(hoje(), 1) }), 'Adiada para amanhã.')}>Adiar para amanhã</button>
        <button className="botao leve-b" onClick={() => tentar(() => ajustar(r, { prazo: somarDias(hoje(), 7) }), 'Adiada por uma semana.')}>Para daqui a 7 dias</button>
      </div>
    )
    case 'materias': {
      const m = mediaDaMateria(banco, r.id)
      const p = programaDaMateria(banco, r.id)
      const minutos = listar(banco, 'sessoes').filter((s) => s.dados.materia === r.id).reduce((s, x) => s + (x.dados.minutos || 0), 0)
      return (
        <>
          <Numeros lista={[
            ['Média até agora', m ? numero(m.media) : 'Sem notas', m && m.pesoAvaliado < m.pesoTotal ? `Faltam notas: ${numero(m.pesoAvaliado)} de ${numero(m.pesoTotal)} de peso` : d.media ? `Precisa de ${numero(d.media)}` : undefined],
            ['Horas de estudo', duracao(minutos)],
          ]} />
          {p.total > 0 && <Progresso nome="Programa estudado" valor={`${p.feitos} de ${p.total}`} fracao={fracao(p.feitos, p.total)} />}
        </>
      )
    }
    case 'tcc': {
      const e = listar(banco, 'tccEtapas').filter((x) => x.dados.tcc === r.id)
      const f = e.filter((x) => x.dados.status === 'Concluída').length
      return e.length ? <Progresso nome="Etapas concluídas" valor={`${f} de ${e.length}`} fracao={fracao(f, e.length)} /> : null
    }
    case 'disciplinas': {
      const a = listar(banco, 'assuntos').filter((x) => x.dados.disciplina === r.id)
      const ids = new Set(listar(banco, 'questoes').filter((q) => q.dados.disciplina === r.id).map((q) => q.id))
      const t = listar(banco, 'tentativas').filter((x) => ids.has(x.dados.questao))
      const minutos = listar(banco, 'sessoes').filter((s) => s.dados.disciplina === r.id).reduce((s, x) => s + (x.dados.minutos || 0), 0)
      const f = a.filter(foiEstudado).length
      return (
        <>
          <Numeros lista={[
            ['Acertos', t.length ? porcento(t.filter((x) => x.dados.acertou).length / t.length) : 'Sem dados', t.length ? plural(t.length, 'resposta', 'respostas') : undefined],
            ['Horas de estudo', duracao(minutos)],
          ]} />
          {a.length > 0 && <Progresso nome="Assuntos estudados" valor={`${f} de ${a.length}`} fracao={fracao(f, a.length)} />}
        </>
      )
    }
    case 'questoes': return <div className="linha-botoes" style={{ marginTop: 0 }}><button className="botao" onClick={() => ir(`questoes/${r.id}`)}>Responder</button></div>
    case 'revisoes': return d.concluida ? null : (
      <button className="botao" onClick={() => tentar(() => ajustar(r, concluirRevisao(d)), 'Revisão registrada.')}>Revisei hoje</button>
    )
    case 'contas': return <Numeros lista={[['Saldo atual', dinheiro(saldoConta(banco, r))], ['Saldo inicial', dinheiro(d.saldoInicial ?? 0), dataCurta(d.desde)]]} />
    case 'cartoes': {
      const minhas = faturas(banco).filter((f) => f.cartao.id === r.id)
      const abertas = minhas.filter((f) => f.pendente > 0)
      return (
        <>
          <Numeros lista={[['Limite disponível', dinheiro(limiteDisponivel(banco, r)), `de ${dinheiro(d.limite)}`], ['A pagar no total', dinheiro(abertas.reduce((s, f) => s + f.pendente, 0)), 'Inclui parcelas futuras']]} />
          <Secao titulo="Faturas" acao={<button onClick={() => abrirFormulario({ colecao: 'compras', iniciais: { cartao: r.id } })}>Nova compra</button>}>
            <ul className="itens">{(minhas.length ? minhas : [fatura(banco, r, mesDe(hoje()))]).map((f) => (
              <li key={f.mes}><a className="corpo" href={`#/fatura/${r.id}/${f.mes}`}><div className="texto"><div className="t maiuscula">{nomeDoMes(f.mes)}</div><div className="s">{f.situacao} · vence {dataCurta(f.venceEm)}</div></div><div className="v num">{dinheiro(f.total)}</div></a></li>
            ))}</ul>
          </Secao>
        </>
      )
    }
    case 'reservas': {
      const s = saldoReserva(banco, r)
      return <><Numeros lista={[['Guardado', dinheiro(s)], d.meta && ['Falta', dinheiro(Math.max(0, d.meta - s))]]} />{d.meta && <Progresso nome="Meta" valor={porcento(s / d.meta)} fracao={s / d.meta} />}</>
    }
    case 'viagens': {
      const linhas = contasDaViagem(banco, r)
      if (!linhas.length) return null
      const previsto = linhas.reduce((s, l) => s + l.previsto, 0)
      const realizado = linhas.reduce((s, l) => s + l.realizado, 0)
      return (
        <>
          <Numeros lista={[['Previsto', dinheiro(previsto)], ['Gasto', dinheiro(realizado), previsto ? (realizado > previsto ? `${dinheiro(realizado - previsto)} acima` : `${dinheiro(previsto - realizado)} de folga`) : undefined]]} />
          {linhas.map((l) => <Progresso key={l.categoria} nome={l.categoria} valor={`${dinheiro(l.realizado)} de ${dinheiro(l.previsto)}`} fracao={l.previsto ? l.realizado / l.previsto : l.realizado ? 1 : 0} />)}
        </>
      )
    }
    case 'desejos': return d.status === 'Comprado' ? null : <Comprar r={r} />
    case 'obras': {
      const c = listar(banco, 'capitulos').filter((x) => x.dados.obra === r.id)
      const total = Math.max(d.capitulosPrevistos ?? 0, c.length)
      const f = c.filter((x) => x.dados.status === 'Concluído').length
      return total ? <Progresso nome="Capítulos concluídos" valor={`${f} de ${total}`} fracao={f / total} /> : null
    }
    case 'planosLeitura': case 'projetos': {
      const l: { feito?: boolean }[] = (r.colecao === 'projetos' ? d.etapas : d.capitulos) ?? []
      const f = l.filter((x) => x.feito).length
      return l.length ? <Progresso nome="Progresso" valor={`${f} de ${l.length}`} fracao={f / l.length} /> : null
    }
    case 'metas': {
      const p = progressoMeta(banco, r)
      return <Progresso nome={p.semDados ? 'Sem registros ainda' : p.teto ? 'Média atual (o alvo é o máximo)' : 'Progresso'} valor={`${numero(p.atual)} de ${numero(p.alvo)}`} fracao={p.fracao} />
    }
    case 'sono': return <Numeros lista={[['Dormiu', duracao(minutosDeSono(d as { dormiu: string; acordou: string })), d.cochilo ? `mais ${duracao(d.cochilo)} de cochilo` : undefined]]} />
    case 'refeicoes': return d.itens?.length ? <Numeros lista={NUTRIENTES.map((n) => [{ kcal: 'Calorias', proteinas: 'Proteínas', carboidratos: 'Carboidratos', gorduras: 'Gorduras', fibras: 'Fibras' }[n], `${numero(d.itens.reduce((s: number, i: Record<string, number>) => s + (i[n] || 0), 0))} ${n === 'kcal' ? 'kcal' : 'g'}`])} /> : null
    case 'habitos': {
      const s = situacaoHabito(banco, r)
      const marcados = new Set(listar(banco, 'marcas').filter((m) => m.dados.habito === r.id).map((m) => m.dados.data))
      return (
        <>
          <Numeros lista={[['Sequência', d.frequencia === 'Semanal' ? plural(s.sequencia, 'semana', 'semanas') : plural(s.sequencia, 'dia', 'dias')], ['Últimos 30 dias', porcento(s.consistencia)]]} />
          <div className="calendario calor" style={{ marginTop: 16 }} aria-label="Últimas 5 semanas">
            {intervalo(somarDias(hoje(), -34), hoje()).map((dia) => <i key={dia} className={marcados.has(dia) ? 'sim' : ''} title={dataCurta(dia)}>{Number(dia.slice(8))}</i>)}
          </div>
        </>
      )
    }
    default: return null
  }
}

function Comprar({ r }: { r: Registro }) {
  const { nome, preco, categoria } = r.dados
  // O desejo só vira "comprado" quando a despesa é salva: um lançamento, uma vez.
  const lancar = (colecao: 'despesas' | 'compras') =>
    abrirFormulario({ colecao, iniciais: { descricao: nome, valor: preco, categoria: categoria === 'Beleza' ? 'Beleza' : 'Compras' }, aoSalvar: () => void tentar(() => ajustar(r, { status: 'Comprado' })) })
  return (
    <>
      <p className="leve">Comprou? Registre a despesa ou só marque.</p>
      <div className="linha-botoes" style={{ marginTop: 8 }}>
        <button className="botao leve-b" onClick={() => lancar('despesas')}>Paguei da conta</button>
        <button className="botao leve-b" onClick={() => lancar('compras')}>No cartão</button>
        <button className="botao leve-b" onClick={() => tentar(() => ajustar(r, { status: 'Comprado' }), 'Marcado como comprado.')}>Só marcar</button>
      </div>
    </>
  )
}

/** Ações extras no topo de algumas listas. */
export function ExtrasDaLista({ id, banco }: { id: string; banco: Banco }) {
  if (id === 'disciplinas' && !listar(banco, id).length) {
    return <div className="linha-botoes"><button className="botao leve-b" onClick={() => tentar(() => salvarVarios(DISCIPLINAS_SUGERIDAS.map((nome) => ({ colecao: id, dados: { nome } }))), 'Lista criada. Confira com o edital.')}>Usar a lista sugerida da 1ª fase</button></div>
  }
  if (id === 'cronograma') {
    const atrasados = listar(banco, id).filter((r) => !r.dados.feito && r.dados.data < hoje())
    if (atrasados.length) return <div className="linha-botoes"><button className="botao leve-b" onClick={() => tentar(() => salvarVarios(atrasados.map((r) => ({ colecao: id, id: r.id, dados: { ...r.dados, data: hoje() } }))), 'Atrasados trazidos para hoje.')}>Trazer {plural(atrasados.length, 'atrasado', 'atrasados')} para hoje</button></div>
  }
  if (id === 'agua') {
    return <div className="linha-botoes">{[200, 300, 500].map((ml) => <button key={ml} className="botao leve-b" onClick={() => tentar(() => salvar('agua', { data: hoje(), ml }), `${ml} ml registrados.`)}>{ml} ml</button>)}</div>
  }
  if (id === 'questoes') return <div className="linha-botoes"><button className="botao leve-b" onClick={() => ir('questoes')}>Resolver questões</button></div>
  if (id === 'flashcards') return <div className="linha-botoes"><button className="botao leve-b" onClick={() => ir('cartoes')}>Revisar cartões</button></div>
  return null
}
