import { type ReactNode, useState } from 'react'
import { ajustar, excluir, salvar, useBanco, useConfig } from '../dados/loja'
import { listar, type Banco } from '../dados/tipos'
import { areas } from '../modelo'
import { eventos, type Evento } from '../regras/agenda'
import { hoje, somarDias } from '../regras/datas'
import { dataLonga, numero, plural, relativo } from '../regras/formato'
import { indicador } from '../regras/indicadores'
import { progressoMeta } from '../regras/metas'
import { aguaNoDia, metasDoAno, situacaoHabito } from '../regras/saude'
import { Progresso, Secao, tentar, Trilho } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { lembretesAtivos } from './Ajustes'
import { ListaRegistros, ordenar } from './registros'
import { colecao } from '../modelo'

export const CARTOES = { hoje: 'Compromissos de hoje', prioridades: 'Prioridades', habitos: 'Hábitos e água', lembretes: 'Lembretes', metas: 'Metas', indice: 'Índice das áreas' } as const
export type Cartao = keyof typeof CARTOES
export interface ConfigCartao { id: Cartao; visivel: boolean }

export function cartoesDoPainel(config: Readonly<Record<string, unknown>>): ConfigCartao[] {
  const salvos = ((config.painel as ConfigCartao[] | undefined) ?? []).filter((c) => c.id in CARTOES)
  const novos = (Object.keys(CARTOES) as Cartao[]).filter((id) => !salvos.some((c) => c.id === id))
  return [...salvos, ...novos.map((id) => ({ id, visivel: true }))]
}

const saudacao = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function LinhaEvento({ e, banco, comDia }: { e: Evento; banco: Banco; comDia?: boolean }) {
  const r = listar(banco, e.colecao).find((x) => x.id === e.registroId)
  const CORES: Record<string, string> = { Vinho: '#8a2f43', 'Rosé': '#b9746b', Marrom: '#7a5236', Taupe: '#94826f', Oliva: '#7c7a45' }
  const alternar = () => {
    const c: string[] = r!.dados.concluidos ?? []
    return tentar(() => ajustar(r!, { concluidos: e.concluido ? c.filter((d) => d !== e.data) : [...c, e.data] }))
  }
  return (
    <li className={`evento${e.concluido ? ' feito' : ''}`}>
      {e.colecao === 'compromissos' && r && <button className="marcar" aria-pressed={!!e.concluido} aria-label={`Concluir ${e.titulo}`} onClick={alternar} />}
      <a className="corpo" href={`#/r/${e.registroId}`}>
        <span className="hora num">{comDia ? relativo(e.data) : e.inicio ?? 'dia todo'}</span>
        <span className="cor" style={{ background: CORES[e.cor ?? ''] }} />
        <span className="texto"><span className="t">{e.titulo}</span><span className="s" style={{ display: 'block' }}>{[e.origem, e.local].filter(Boolean).join(' · ')}</span></span>
      </a>
    </li>
  )
}

export function TelaPainel() {
  const banco = useBanco()
  const config = useConfig()
  const dia = hoje()
  const nome = config.nome as string | undefined
  const instalado = matchMedia('(display-mode: standalone)').matches
  const blocos: Record<Cartao, () => ReactNode> = {
    hoje: () => <Hoje key="hoje" banco={banco} />,
    prioridades: () => <Prioridades key="prioridades" banco={banco} />,
    habitos: () => <Habitos key="habitos" banco={banco} />,
    lembretes: () => <Lembretes key="lembretes" banco={banco} />,
    metas: () => <Metas key="metas" banco={banco} />,
    indice: () => <Secao key="indice" titulo="Índice"><Indice /></Secao>,
  }
  return (
    <>
      <header className="cabeca">
        <div className="numeral maiuscula">{dataLonga(dia)}</div>
        <h1>{saudacao()}{nome ? <>, <em>{nome}</em></> : ''}</h1>
      </header>
      {!instalado && matchMedia('(pointer: coarse)').matches && (
        <p className="painel-fundo">Antes de começar a usar, instale pelo Safari: toque no Menu da Página (ao lado do endereço), em Compartilhar, e role a lista até “Adicionar à Tela de Início”. O que for escrito aqui no navegador não vai junto para o app instalado.</p>
      )}
      <LembreteBackup banco={banco} />
      {cartoesDoPainel(config).filter((c) => c.visivel).map((c) => blocos[c.id]())}
    </>
  )
}

function LembreteBackup({ banco }: { banco: Banco }) {
  const ultimo = useConfig().ultimoBackup as number | undefined
  const total = Object.values(banco).reduce((s, l) => s + l.length, 0)
  const dias = ultimo ? Math.floor((Date.now() - ultimo) / 86_400_000) : null
  if (total < 15 || (dias !== null && dias < 7)) return null
  return <p className="painel-fundo">{dias === null ? 'Seus dados só existem neste aparelho.' : `O último backup foi há ${dias} dias.`} <a href="#/ajustes">Fazer backup</a></p>
}

function Hoje({ banco }: { banco: Banco }) {
  const lista = eventos(banco, hoje(), hoje())
  const feitas = lista.filter((e) => e.concluido).length
  return (
    <Secao titulo="Hoje" acao={<a href="#/agenda">Agenda</a>}>
      {lista.length ? <ul className="itens">{lista.map((e) => <LinhaEvento key={e.registroId + e.titulo} e={e} banco={banco} />)}</ul> : <p className="vazio">Nada marcado para hoje.</p>}
      {feitas > 0 && <p className="aviso">{plural(feitas, 'atividade concluída', 'atividades concluídas')} de {lista.length}.</p>}
    </Secao>
  )
}

function Prioridades({ banco }: { banco: Banco }) {
  const [nova, setNova] = useState('')
  const abertas = ordenar(colecao('tarefas'), listar(banco, 'tarefas').filter((t) => t.dados.status !== 'Concluída' && t.dados.status !== 'Cancelada'))
  const criar = async () => {
    const titulo = nova.trim()
    if (titulo && (await tentar(() => salvar('tarefas', { titulo, prioridade: 'Média', status: 'Pendente' })))) setNova('')
  }
  return (
    <Secao titulo="Prioridades" acao={<a href="#/c/tarefas">{abertas.length > 5 ? `Todas (${abertas.length})` : 'Tarefas'}</a>}>
      <form className="com-botao campo" style={{ margin: '14px 0 4px' }} onSubmit={(e) => { e.preventDefault(); void criar() }}>
        <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Anotar uma tarefa" aria-label="Nova tarefa" enterKeyHint="done" />
        <button type="submit">Incluir</button>
      </form>
      <ListaRegistros registros={abertas.slice(0, 5)} banco={banco} />
    </Secao>
  )
}

function Habitos({ banco }: { banco: Banco }) {
  const dia = hoje()
  const agua = aguaNoDia(banco, dia)
  const meta = metasDoAno(banco, Number(dia.slice(0, 4))).agua
  const habitos = listar(banco, 'habitos').filter((h) => !h.dados.arquivado).map((h) => situacaoHabito(banco, h))
  return (
    <Secao titulo="Hábitos" acao={<button onClick={() => abrirFormulario({ colecao: 'habitos' })}>Novo hábito</button>}>
      <div className="progresso">
        <div className="topo"><span>Água</span><span className="leve num">{numero(agua)} de {numero(meta)} ml</span></div>
        <Trilho fracao={agua / meta} rotulo="Água" />
        <div className="fichas">{[200, 300, 500].map((ml) => <button key={ml} className="ficha" onClick={() => tentar(() => salvar('agua', { data: dia, ml }))}>+ {ml} ml</button>)}</div>
      </div>
      <ul className="itens">
        {habitos.map((s) => (
          <li key={s.habito.id}>
            <button className="marcar" aria-pressed={s.feitoHoje} aria-label={`Marcar ${s.habito.dados.nome}`} onClick={() => tentar(() => (s.marcaDeHoje ? excluir(s.marcaDeHoje) : salvar('marcas', { habito: s.habito.id, data: dia })))} />
            <a className="corpo" href={`#/r/${s.habito.id}`}>
              <span className="texto t">{s.habito.dados.nome}</span>
              <span className="v num">{s.habito.dados.frequencia === 'Semanal' ? `${s.naSemana} de ${s.alvoSemana}` : s.sequencia ? plural(s.sequencia, 'dia', 'dias') : ''}</span>
            </a>
          </li>
        ))}
      </ul>
    </Secao>
  )
}

function Lembretes({ banco }: { banco: Banco }) {
  const config = useConfig()
  const dia = hoje()
  const ativos = lembretesAtivos(config)
  const lista = eventos(banco, somarDias(dia, -30), somarDias(dia, 30)).filter((e) => {
    const l = ativos[e.colecao]
    if (!l?.ativo || e.concluido || e.data === dia) return false
    // Passado só interessa para o que ficou por fazer.
    if (e.data < dia) return ['tarefas', 'avaliacoes', 'revisoes', 'cronograma', 'despesas', 'tccEtapas', 'cartoes'].includes(e.colecao)
    return e.data <= somarDias(dia, l.dias)
  })
  if (!lista.length) return null
  return <Secao titulo="Lembretes" acao={<a href="#/ajustes">Escolher</a>}><ul className="itens">{lista.slice(0, 8).map((e) => <LinhaEvento key={e.registroId + e.data + e.titulo} e={e} banco={banco} comDia />)}</ul></Secao>
}

function Metas({ banco }: { banco: Banco }) {
  const metas = listar(banco, 'metas').filter((m) => m.dados.periodo !== 'Personalizada' || m.dados.prazo >= hoje())
  if (!metas.length) return null
  return (
    <Secao titulo="Metas" acao={<a href="#/c/metas">Todas</a>}>
      {metas.slice(0, 5).map((m) => {
        const p = progressoMeta(banco, m)
        return <Progresso key={m.id} href={`#/r/${m.id}`} nome={m.dados.nome} valor={p.semDados ? 'sem registros' : `${numero(p.atual)} de ${p.teto ? 'até ' : ''}${numero(p.alvo)}`} fracao={p.fracao} />
      })}
    </Secao>
  )
}

export function Indice() {
  const banco = useBanco()
  const ocultas = (useConfig().areasOcultas as string[] | undefined) ?? []
  return (
    <ol className="indice">
      {areas.map((a) => (
        <li key={a.id}><a href={`#/a/${a.id}`}><span className="rom">{a.numeral}</span><span className="nome">{a.nome}</span><span className="pontos" />{!ocultas.includes(a.id) && <span className="marca num">{indicador(banco, a.id)}</span>}</a></li>
      ))}
    </ol>
  )
}
