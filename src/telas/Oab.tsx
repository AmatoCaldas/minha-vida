import { useEffect, useMemo, useRef, useState } from 'react'
import { ajustar, salvar, salvarVarios, useBanco } from '../dados/loja'
import { achar, listar, type Banco, type Registro } from '../dados/tipos'
import { LETRAS } from '../modelo/oab'
import { diasEntre, hoje, inicioDaSemana, mesDe, somarDias } from '../regras/datas'
import { assuntosDaEdicao, cartoesParaHoje, dataDaProva, desempenhoPor, edicaoAtual, foiEstudado, MINIMO_CONFIAVEL, responderCartao, resumoOab, type Desempenho, type Nivel } from '../regras/estudos'
import { dataCurta, duracao, numero, plural, porcento } from '../regras/formato'
import { Cabeca, Numeros, Progresso, Secao, tentar, Vazio } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { Barras, Colunas } from '../ui/graficos'
import { ir } from '../rotas'

const CRONOMETRO = 'cronometro'
const comoBarras = (d: Desempenho[]) => d.map((x) => ({ nome: x.nome, valor: x.acertos / x.total, texto: `${porcento(x.acertos / x.total)} de ${x.total}${x.total < MINIMO_CONFIAVEL ? ' (poucos dados)' : ''}` }))

export function ResumoOabTela({ b }: { b: Banco }) {
  const e = edicaoAtual(b)
  const dia = hoje()
  if (!e) return <Vazio texto="Qual edição você está preparando? Com a data da prova, a contagem começa."><button className="botao" onClick={() => abrirFormulario({ colecao: 'edicoes' })}>Cadastrar edição</button></Vazio>
  const prova = dataDaProva(e)
  const geral = resumoOab(b, e.id)
  const doDia = resumoOab(b, e.id, dia, dia)
  const semana = resumoOab(b, e.id, inicioDaSemana(dia), dia)
  const mes = resumoOab(b, e.id, `${mesDe(dia)}-01`, dia)
  const confiaveis = desempenhoPor(b, 'disciplina').filter((d) => d.total >= MINIMO_CONFIAVEL)
  const revisoes = listar(b, 'revisoes').filter((r) => !r.dados.concluida && r.dados.data <= dia).length
  const cartoes = cartoesParaHoje(b).length
  const metaMin = e.dados.metaMinutos || 0
  const metaQ = e.dados.metaQuestoes || 0
  return (
    <>
      <p className="leve"><a href={`#/r/${e.id}`}>{e.dados.nome}</a> · {e.dados.faseAtual ?? '1ª fase'}</p>
      {prova ? <p className="destaque num">{prova < dia ? 'Prova feita' : prova === dia ? 'É hoje' : <>{diasEntre(dia, prova)}<span className="leve" style={{ letterSpacing: 0 }}> {diasEntre(dia, prova) === 1 ? 'dia' : 'dias'} até {dataCurta(prova)}</span></>}</p> : <p className="aviso">Informe a data da prova na edição para ver a contagem.</p>}
      <div className="linha-botoes">
        <button className="botao" onClick={() => ir('estudar')}>Estudar agora</button>
        <button className="botao leve-b" onClick={() => ir('questoes')}>Questões</button>
        <button className="botao leve-b" onClick={() => ir('cartoes')}>Flashcards{cartoes ? ` (${cartoes})` : ''}</button>
      </div>
      <Secao titulo="Metas" acao={<a href="#/relatorios">Relatórios</a>}>
        {metaMin > 0 && <Progresso nome="Estudo hoje" valor={`${duracao(doDia.minutos)} de ${duracao(metaMin)}`} fracao={doDia.minutos / metaMin} />}
        {metaMin > 0 && <Progresso nome="Nesta semana" valor={`${duracao(semana.minutos)} de ${duracao(metaMin * 7)}`} fracao={semana.minutos / (metaMin * 7)} />}
        {metaQ > 0 && <Progresso nome="Questões hoje" valor={`${doDia.questoes} de ${metaQ}`} fracao={doDia.questoes / metaQ} />}
        {metaQ > 0 && <Progresso nome="Questões no mês" valor={`${numero(mes.questoes)} de ${numero(metaQ * 30)}`} fracao={mes.questoes / (metaQ * 30)} />}
      </Secao>
      <Numeros lista={[
        ['Horas estudadas', duracao(geral.minutos)], ['Questões', numero(geral.questoes)],
        ['Acertos', geral.respondidas ? porcento(geral.acertos / geral.respondidas) : 'Sem dados', geral.respondidas && geral.respondidas < MINIMO_CONFIAVEL ? 'poucas respostas ainda' : undefined], ['Simulados', numero(geral.simulados)],
        confiaveis.length > 1 && ['Melhor disciplina', confiaveis.at(-1)!.nome, porcento(confiaveis.at(-1)!.acertos / confiaveis.at(-1)!.total)],
        confiaveis.length > 1 && ['Pede atenção', confiaveis[0].nome, porcento(confiaveis[0].acertos / confiaveis[0].total)],
      ]} />
      {geral.assuntos > 0 && <Progresso nome="Conteúdo do edital" valor={`${geral.estudados} de ${geral.assuntos}`} fracao={geral.estudados / geral.assuntos} href="#/c/assuntos" />}
      {revisoes > 0 && <p className="painel-fundo">{plural(revisoes, 'revisão esperando', 'revisões esperando')}. <a href="#/c/revisoes">Ver revisões</a></p>}
    </>
  )
}

interface Cronometro { inicio: number | null; acumulado: number; disciplina?: string; assunto?: string; contexto: string; materia?: string; fase?: string }
const PARADO: Cronometro = { inicio: null, acumulado: 0, contexto: 'OAB', fase: '1ª fase' }
function lerCronometro(): Cronometro {
  try { return { ...PARADO, ...JSON.parse(localStorage.getItem(CRONOMETRO) ?? '{}') } } catch { return PARADO }
}

/** O tempo vem do relógio, não de um contador: continua certo mesmo se o iPhone suspender o app. */
export function TelaEstudar() {
  const banco = useBanco()
  const [c, setC] = useState(lerCronometro)
  const [agora, setAgora] = useState(Date.now())
  const mudar = (m: Partial<Cronometro>) => {
    const novo = { ...c, ...m }
    localStorage.setItem(CRONOMETRO, JSON.stringify(novo))
    setC(novo)
    setAgora(Date.now())
  }
  useEffect(() => {
    if (!c.inicio) return
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [c.inicio])
  const ms = c.acumulado + (c.inicio ? Math.max(0, agora - c.inicio) : 0)
  const s = Math.floor(ms / 1000)
  const relogio = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).slice(s < 3600 ? 1 : 0).join(':')
  const rodando = !!c.inicio
  const encerrar = () => {
    mudar({ inicio: null, acumulado: ms })
    abrirFormulario({
      colecao: 'sessoes',
      iniciais: { data: hoje(), minutos: Math.max(1, Math.round(ms / 60_000)), contexto: c.contexto, disciplina: c.disciplina, assunto: c.assunto, materia: c.materia, fase: c.fase, edicao: c.contexto === 'OAB' ? edicaoAtual(banco)?.id : undefined },
      aoSalvar: (r) => { localStorage.removeItem(CRONOMETRO); setC(PARADO); ir(`r/${r.id}`) },
    })
  }
  const lista = c.contexto === 'OAB' ? 'disciplinas' : 'materias'
  const campo = c.contexto === 'OAB' ? 'disciplina' : 'materia'
  const assuntos = listar(banco, 'assuntos').filter((a) => a.dados.disciplina === c.disciplina)
  return (
    <>
      <Cabeca titulo="Estudar agora" />
      <div className="fichas">{['OAB', 'Faculdade', 'TCC'].map((x) => <button key={x} className="ficha" aria-pressed={c.contexto === x} onClick={() => mudar({ contexto: x, disciplina: undefined, assunto: undefined, materia: undefined })}>{x}</button>)}</div>
      {c.contexto !== 'TCC' && (
        <div className="campo" style={{ marginTop: 16 }}>
          <label htmlFor="alvo">{c.contexto === 'OAB' ? 'Disciplina' : 'Matéria'}</label>
          <select id="alvo" value={c[campo] ?? ''} onChange={(e) => mudar({ [campo]: e.target.value || undefined, assunto: undefined })}>
            <option value="">Escolher…</option>
            {listar(banco, lista).map((d) => <option key={d.id} value={d.id}>{d.dados.nome}</option>)}
          </select>
        </div>
      )}
      {c.contexto === 'OAB' && assuntos.length > 0 && (
        <div className="campo">
          <label htmlFor="assunto">Assunto</label>
          <select id="assunto" value={c.assunto ?? ''} onChange={(e) => mudar({ assunto: e.target.value || undefined })}><option value="">Escolher…</option>{assuntos.map((a) => <option key={a.id} value={a.id}>{a.dados.titulo}</option>)}</select>
        </div>
      )}
      <div className="relogio" role="timer">{relogio}</div>
      <div className="linha-botoes" style={{ justifyContent: 'center' }}>
        <button className="botao" onClick={() => mudar(rodando ? { inicio: null, acumulado: ms } : { inicio: Date.now() })}>{rodando ? 'Pausar' : ms ? 'Retomar' : 'Começar'}</button>
        {ms > 0 && <button className="botao leve-b" onClick={encerrar}>Encerrar e registrar</button>}
        {ms > 0 && !rodando && <button className="botao leve-b" onClick={() => { localStorage.removeItem(CRONOMETRO); setC(PARADO) }}>Zerar</button>}
      </div>
      <p className="aviso" style={{ textAlign: 'center', marginTop: 20 }}>Pode bloquear o iPhone: a contagem continua.</p>
    </>
  )
}

type Modo = 'Todas' | 'Nunca feitas' | 'Caderno de erros'
export function TelaQuestoes({ id }: { id?: string }) {
  const banco = useBanco()
  const [modo, setModo] = useState<Modo>('Todas')
  const [disciplina, setDisciplina] = useState('')
  const [tipo, setTipo] = useState('')
  const [posicao, setPosicao] = useState(0)
  const [marcada, setMarcada] = useState('')
  const [respondida, setRespondida] = useState(false)
  const inicio = useRef(banco)
  const [rodada, setRodada] = useState(0)
  // A fila é montada uma vez por filtro: responder não pode embaralhar o que está na tela.
  const fila = useMemo(() => {
    const feitas = new Set(listar(inicio.current, 'tentativas').map((t) => t.dados.questao))
    return listar(inicio.current, 'questoes')
      .filter((q) => (id ? q.id === id : (!disciplina || q.dados.disciplina === disciplina) && (modo === 'Todas' || (modo === 'Nunca feitas' ? !feitas.has(q.id) : q.dados.noCaderno && !q.dados.revisada && (!tipo || q.dados.tipoErro === tipo)))))
      .map((q) => q.id)
  }, [id, modo, disciplina, tipo, rodada])
  const q = achar(banco, 'questoes', fila[posicao])
  const recomecar = () => { inicio.current = banco; setRodada(rodada + 1); setPosicao(0); setMarcada(''); setRespondida(false) }
  const responder = () => tentar(async () => {
    await salvar('tentativas', { questao: q!.id, resposta: marcada, acertou: marcada === q!.dados.gabarito, data: hoje(), edicao: edicaoAtual(banco)?.id })
    setRespondida(true)
  })
  const acertou = q && marcada === q.dados.gabarito
  const tentativas = q ? listar(banco, 'tentativas').filter((t) => t.dados.questao === q.id) : []
  const tipos = [...new Set(listar(banco, 'questoes').map((x) => x.dados.tipoErro).filter(Boolean))] as string[]
  return (
    <>
      <Cabeca titulo="Questões" />
      {!id && (
        <>
          <div className="filtros">{(['Todas', 'Nunca feitas', 'Caderno de erros'] as const).map((m) => <button key={m} className="ficha" aria-pressed={modo === m} onClick={() => { recomecar(); setModo(m) }}>{m}</button>)}</div>
          <div className="campo">
            <label htmlFor="disc">Disciplina</label>
            <select id="disc" value={disciplina} onChange={(e) => { recomecar(); setDisciplina(e.target.value) }}><option value="">Todas</option>{listar(banco, 'disciplinas').map((d) => <option key={d.id} value={d.id}>{d.dados.nome}</option>)}</select>
          </div>
          {modo === 'Caderno de erros' && tipos.length > 0 && <div className="filtros"><button className="ficha" aria-pressed={!tipo} onClick={() => { recomecar(); setTipo('') }}>Todo tipo de erro</button>{tipos.map((t) => <button key={t} className="ficha" aria-pressed={tipo === t} onClick={() => { recomecar(); setTipo(t) }}>{t}</button>)}</div>}
        </>
      )}
      {!q ? (
        <Vazio texto={fila.length ? 'Você chegou ao fim desta seleção.' : 'Nenhuma questão por aqui.'}>
          {fila.length ? <button className="botao" onClick={recomecar}>Recomeçar</button> : <button className="botao" onClick={() => abrirFormulario({ colecao: 'questoes', aoSalvar: (r) => ir(`questoes/${r.id}`) })}>Cadastrar questão</button>}
        </Vazio>
      ) : (
        <>
          <p className="leve" style={{ marginBottom: 10 }}>{[!id && `${posicao + 1} de ${fila.length}`, achar(banco, 'disciplinas', q.dados.disciplina)?.dados.nome, q.dados.edicaoProva].filter(Boolean).join(' · ')}</p>
          <p className="enunciado">{q.dados.enunciado}</p>
          {LETRAS.map((l) => (
            <button key={l} className={`alternativa${respondida && l === q.dados.gabarito ? ' certa' : respondida && l === marcada ? ' errada' : ''}`} aria-pressed={marcada === l} disabled={respondida} onClick={() => setMarcada(l)}><b>{l}</b><span>{q.dados[`alt${l}`]}</span></button>
          ))}
          {!respondida ? <div className="linha-botoes"><button className="botao" disabled={!marcada} onClick={responder}>Responder</button></div> : (
            <div role="status">
              <div className="painel-fundo">
                <h3>{acertou ? 'Certa.' : `Errada. A resposta é ${q.dados.gabarito}.`}</h3>
                {q.dados.comentario && <p style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{q.dados.comentario}</p>}
                {q.dados.fundamento && <p className="aviso">{q.dados.fundamento}</p>}
                <p className="aviso">Nesta questão: {tentativas.filter((t) => t.dados.acertou).length} de {plural(tentativas.length, 'tentativa certa', 'tentativas certas')}.</p>
              </div>
              <div className="linha-botoes">
                <button className="botao" onClick={() => { if (id) return ir('questoes'); setPosicao(posicao + 1); setMarcada(''); setRespondida(false) }}>{id ? 'Mais questões' : 'Próxima'}</button>
                {!acertou && (!q.dados.noCaderno || q.dados.revisada) && <button className="botao leve-b" onClick={() => tentar(() => ajustar(q, { noCaderno: true, revisada: false }), 'No caderno de erros. Anote o motivo na ficha.')}>Mandar ao caderno de erros</button>}
                {q.dados.noCaderno && !q.dados.revisada && <button className="botao leve-b" onClick={() => tentar(() => ajustar(q, { revisada: true }), 'Marcada como revisada.')}>Já revisei</button>}
                <a className="botao leve-b" href={`#/r/${q.id}`}>Abrir ficha</a>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}

export function TelaCartoes() {
  const banco = useBanco()
  const [fila, setFila] = useState<string[]>(() => cartoesParaHoje(banco).map((c) => c.id))
  const [virado, setVirado] = useState(false)
  const [feitos, setFeitos] = useState(0)
  const c = achar(banco, 'flashcards', fila[0])
  const responder = async (nivel: Nivel) => {
    if (!(await tentar(() => ajustar(c!, responderCartao(c!.dados, nivel))))) return
    // O difícil reaparece no fim da rodada de hoje.
    setFila(nivel === 'Difícil' && fila.length > 1 ? [...fila.slice(1), fila[0]] : fila.slice(1))
    setVirado(false)
    setFeitos(feitos + 1)
  }
  return (
    <>
      <Cabeca titulo="Flashcards" texto={c ? plural(fila.length, 'cartão para hoje', 'cartões para hoje') : undefined} />
      {!c ? <Vazio texto={feitos ? `Pronto: ${plural(feitos, 'resposta', 'respostas')} nesta rodada.` : 'Nenhum cartão para revisar hoje.'}><button className="botao" onClick={() => abrirFormulario({ colecao: 'flashcards' })}>Criar cartão</button></Vazio> : (
        <>
          <button className="cartao-estudo" onClick={() => setVirado(!virado)} aria-live="polite"><span className="leve" style={{ fontFamily: 'var(--corpo)' }}>{virado ? 'Resposta' : 'Pergunta'}</span>{virado ? c.dados.verso : c.dados.frente}</button>
          <div className="linha-botoes" style={{ justifyContent: 'center' }}>
            {virado ? (['Difícil', 'Médio', 'Fácil'] as const).map((n) => <button key={n} className="botao leve-b" onClick={() => responder(n)}>{n}</button>) : <button className="botao" onClick={() => setVirado(true)}>Ver resposta</button>}
          </div>
        </>
      )}
    </>
  )
}

export function TelaRelatorios() {
  const banco = useBanco()
  const [edicao, setEdicao] = useState(edicaoAtual(banco)?.id ?? '')
  const daEdicao = (r: Registro) => !edicao || !r.dados.edicao || r.dados.edicao === edicao
  const tentativas = listar(banco, 'tentativas').filter(daEdicao)
  const disciplinas = desempenhoPor(banco, 'disciplina', tentativas)
  const assuntos = desempenhoPor(banco, 'assunto', tentativas)
  const sessoes = listar(banco, 'sessoes').filter((s) => s.dados.contexto === 'OAB' && daEdicao(s))
  const minutos = new Map<string, number>()
  for (const s of sessoes) { const n = achar(banco, 'disciplinas', s.dados.disciplina)?.dados.nome ?? 'Sem disciplina'; minutos.set(n, (minutos.get(n) ?? 0) + (s.dados.minutos || 0)) }
  const semanas = Array.from({ length: 10 }, (_, i) => somarDias(inicioDaSemana(hoje()), -7 * (9 - i)))
  const porSemana = (valor: (de: string, ate: string) => number) => semanas.map((de) => ({ rotulo: de.slice(8), nome: `Semana de ${dataCurta(de)}`, valores: [valor(de, somarDias(de, 6))] }))
  const doEdital = assuntosDaEdicao(banco, edicao || undefined)
  const semRevisao = doEdital.filter((a) => a.dados.status === 'Estudado')
  const naoVistos = doEdital.filter((a) => !foiEstudado(a))
  const recorrentes = listar(banco, 'questoes').map((q) => ({ q, erros: tentativas.filter((t) => t.dados.questao === q.id && !t.dados.acertou).length })).filter((x) => x.erros > 1).sort((x, y) => y.erros - x.erros).slice(0, 8)
  const simulados = [...listar(banco, 'simulados')].filter(daEdicao).sort((x, y) => x.dados.data.localeCompare(y.dados.data))
  return (
    <>
      <Cabeca titulo="Relatórios da OAB" texto="Tudo aqui sai do que você registrou, e de nada além disso." />
      <div className="campo"><label htmlFor="ed">Edição</label><select id="ed" value={edicao} onChange={(e) => setEdicao(e.target.value)}><option value="">Todas as edições</option>{listar(banco, 'edicoes').map((e) => <option key={e.id} value={e.id}>{e.dados.nome}</option>)}</select></div>
      {tentativas.length < MINIMO_CONFIAVEL && <p className="painel-fundo">Ainda há poucas respostas ({tentativas.length}) para tirar conclusões dos percentuais.</p>}
      <Secao titulo="Acertos por disciplina">{disciplinas.length ? <Barras dados={comoBarras(disciplinas)} maximo={1} /> : <p className="vazio">Responda questões para ver o desempenho.</p>}</Secao>
      {assuntos.length > 0 && <Secao titulo="Acertos por assunto"><Barras dados={comoBarras(assuntos)} maximo={1} /></Secao>}
      <Secao titulo="Evolução">
        <Colunas titulo="Horas por semana" dados={porSemana((de, ate) => sessoes.filter((s) => s.dados.data >= de && s.dados.data <= ate).reduce((t, s) => t + (s.dados.minutos || 0), 0))} formato={duracao} />
        <Colunas titulo="Questões por semana" dados={porSemana((de, ate) => tentativas.filter((t) => t.dados.data >= de && t.dados.data <= ate).length)} formato={numero} />
      </Secao>
      {minutos.size > 0 && <Secao titulo="Horas por disciplina"><Barras dados={[...minutos].map(([nome, valor]) => ({ nome, valor, texto: duracao(valor) })).sort((x, y) => y.valor - x.valor)} /></Secao>}
      {simulados.length > 0 && <Secao titulo="Simulados"><Barras maximo={1} dados={simulados.map((s) => ({ nome: `${s.dados.titulo} (${dataCurta(s.dados.data)})`, valor: s.dados.acertos / s.dados.questoes, texto: `${s.dados.acertos}/${s.dados.questoes} · ${porcento(s.dados.acertos / s.dados.questoes)}` }))} /></Secao>}
      <Numeros lista={[['Assuntos não estudados', numero(naoVistos.length)], ['Estudados sem revisão', numero(semRevisao.length)]]} />
      {semRevisao.length > 0 && (
        <div className="linha-botoes"><button className="botao leve-b" onClick={() => {
          const ja = new Set(listar(banco, 'revisoes').filter((r) => !r.dados.concluida).map((r) => r.dados.assunto))
          return tentar(() => salvarVarios(semRevisao.filter((a) => !ja.has(a.id)).map((a) => ({ colecao: 'revisoes', dados: { titulo: a.dados.titulo, disciplina: a.dados.disciplina, assunto: a.id, data: somarDias(hoje(), 1), intervalos: '1, 7, 15, 30, 60', feitas: [] } }))), 'Revisões marcadas a partir de amanhã.')
        }}>Marcar revisão para todos</button></div>
      )}
      {recorrentes.length > 0 && <Secao titulo="Erros que se repetem"><ul className="itens">{recorrentes.map(({ q, erros }) => <li key={q.id}><a className="corpo" href={`#/r/${q.id}`}><span className="texto t">{q.dados.enunciado}</span><span className="v">{plural(erros, 'erro', 'erros')}</span></a></li>)}</ul></Secao>}
      <div className="linha-botoes"><button className="botao leve-b" onClick={() => print()}>Imprimir ou salvar em PDF</button></div>
    </>
  )
}
