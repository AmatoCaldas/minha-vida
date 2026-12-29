import { useDeferredValue, useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useBanco, useConfig } from './dados/loja'
import { areas, existeColecao } from './modelo'
import { anoDe, hoje } from './regras/datas'
import { buscar } from './regras/busca'
import { numero } from './regras/formato'
import { ir, useRota } from './rotas'
import { TelaAgenda } from './telas/Agenda'
import { TelaAjustes, TelaLixeira } from './telas/Ajustes'
import { TelaArea } from './telas/Area'
import { TelaCaptura, TelaGuiaAtalhos } from './telas/Captura'
import { TelaFatura } from './telas/Financeiro'
import { TelaCartoes, TelaEstudar, TelaQuestoes, TelaRelatorios } from './telas/Oab'
import { Indice, TelaPainel } from './telas/Painel'
import { LinhaRegistro, TelaLista, TelaRegistro } from './telas/registros'
import { TelaRetrospectiva } from './telas/Retrospectiva'
import { Avisos, Cabeca, Folha, Icone, Secao } from './ui/base'
import { abrirFormulario, Formularios } from './ui/formulario'

const RAPIDOS: [string, string][] = [
  ['trazer', 'Trazer gastos do banco'], ['tarefas', 'Tarefa'], ['compromissos', 'Compromisso'], ['despesas', 'Despesa'], ['compras', 'Compra no cartão'], ['treinos', 'Treino'], ['refeicoes', 'Refeição'],
  ['questoes', 'Questão da OAB'], ['estudar', 'Sessão de estudo'], ['livros', 'Livro'], ['filmes', 'Filme'], ['diario', 'Leitura espiritual'], ['ideias', 'Ideia de escrita'],
]
/** Atalhos que abrem uma tela em vez de um formulário. */
const TELAS = new Set(['estudar', 'trazer'])

function Tela({ rota: [tela, a, b] }: { rota: string[] }) {
  switch (tela) {
    case '': return <TelaPainel />
    case 'agenda': return <TelaAgenda />
    case 'indice': return <TelaIndice />
    case 'busca': return <TelaBusca />
    case 'ajustes': return <TelaAjustes />
    case 'lixeira': return <TelaLixeira />
    case 'a': return <TelaArea id={a} />
    case 'c': if (existeColecao(a)) return <TelaLista key={a} id={a} />; break
    case 'r': return <TelaRegistro key={a} id={a} />
    case 'fatura': return <TelaFatura cartao={a} mes={b ?? ''} />
    case 'trazer': return a === 'guia' ? <TelaGuiaAtalhos /> : <TelaCaptura />
    case 'estudar': return <TelaEstudar />
    case 'questoes': return <TelaQuestoes key={a} id={a} />
    case 'cartoes': return <TelaCartoes />
    case 'relatorios': return <TelaRelatorios />
    case 'retrospectiva': return <TelaRetrospectiva ano={Number(a) || anoDe(hoje())} />
  }
  return <><Cabeca titulo="Página não encontrada" /><a href="#/">Voltar ao início</a></>
}

function TelaIndice() {
  return (
    <>
      <Cabeca titulo="Índice" semVoltar />
      <Indice />
      <ul className="indice simples secao">
        <li><a href={`#/retrospectiva/${anoDe(hoje())}`}><span className="nome">Retrospectiva do ano</span><span className="pontos" /></a></li>
        <li><a href="#/ajustes"><span className="nome">Ajustes e backup</span><span className="pontos" /></a></li>
      </ul>
    </>
  )
}

function TelaBusca() {
  const banco = useBanco()
  const [termo, setTermo] = useState(() => sessionStorage.getItem('busca') ?? '')
  const adiado = useDeferredValue(termo)
  const grupos = buscar(banco, adiado, 8)
  return (
    <>
      <Cabeca titulo="Buscar" semVoltar />
      <input className="entrada" type="search" value={termo} placeholder="Livro, despesa, anotação, artigo…" aria-label="Buscar em tudo" autoFocus onChange={(e) => { setTermo(e.target.value); sessionStorage.setItem('busca', e.target.value) }} />
      {adiado.trim() && !grupos.length && <p className="vazio">Nada encontrado para “{adiado.trim()}”.</p>}
      {grupos.map((g) => (
        <Secao key={g.colecao.id} titulo={g.colecao.plural} acao={g.total > g.registros.length ? <a href={`#/c/${g.colecao.id}`}>Todos ({numero(g.total)})</a> : undefined}>
          <ul className="itens">{g.registros.map((r) => <LinhaRegistro key={r.id} r={r} banco={banco} />)}</ul>
        </Secao>
      ))}
    </>
  )
}

function useTema() {
  const tema = (useConfig().tema as string) ?? 'sistema'
  useEffect(() => {
    const sistema = matchMedia('(prefers-color-scheme: dark)')
    const aplicar = () => { document.documentElement.dataset.tema = tema === 'escuro' || (tema === 'sistema' && sistema.matches) ? 'escuro' : 'claro' }
    aplicar()
    sistema.addEventListener('change', aplicar)
    return () => sistema.removeEventListener('change', aplicar)
  }, [tema])
}

export function App() {
  const rota = useRota()
  const [rapido, setRapido] = useState(false)
  const { needRefresh: [novaVersao], updateServiceWorker } = useRegisterSW()
  useTema()
  const chave = rota.join('/')
  useEffect(() => { scrollTo(0, 0) }, [chave])
  const atual = (id: string) => (rota[0] === id ? { 'aria-current': 'page' as const } : {})
  const criar = (id: string) => { setRapido(false); if (TELAS.has(id)) ir(id); else abrirFormulario({ colecao: id }) }
  return (
    <div className="app">
      <nav className="lateral" aria-label="Áreas">
        <h2>Minha Vida</h2>
        <button className="botao" onClick={() => setRapido(true)} style={{ marginBottom: 14 }}>Registrar</button>
        <a href="#/" {...atual('')}>Hoje</a><a href="#/agenda" {...atual('agenda')}>Agenda</a><a href="#/busca" {...atual('busca')}>Buscar</a>
        <hr />
        {areas.map((a) => <a key={a.id} href={`#/a/${a.id}`} {...(rota[0] === 'a' && rota[1] === a.id ? { 'aria-current': 'page' as const } : {})}><span className="rom">{a.numeral}</span>{a.nome}</a>)}
        <hr />
        <a href={`#/retrospectiva/${anoDe(hoje())}`} {...atual('retrospectiva')}>Retrospectiva</a><a href="#/ajustes" {...atual('ajustes')}>Ajustes e backup</a>
      </nav>
      <main>
        {novaVersao && <p className="painel-fundo" style={{ marginBottom: 20 }}>Há uma versão nova do app. <button style={{ color: 'var(--vinho)', textDecoration: 'underline', minHeight: 32 }} onClick={() => updateServiceWorker(true)}>Atualizar agora</button></p>}
        <Tela rota={rota} />
      </main>
      <nav className="barra" aria-label="Principal">
        <a href="#/" {...atual('')}><Icone nome="hoje" />Hoje</a>
        <a href="#/agenda" {...atual('agenda')}><Icone nome="agenda" />Agenda</a>
        <button className="mais" aria-label="Registrar" onClick={() => setRapido(true)}><Icone nome="mais" tamanho={26} /></button>
        <a href="#/indice" {...atual('indice')}><Icone nome="indice" />Índice</a>
        <a href="#/busca" {...atual('busca')}><Icone nome="busca" />Buscar</a>
      </nav>
      {rapido && <Folha titulo="Registrar" aoFechar={() => setRapido(false)}><div className="rapido">{RAPIDOS.map(([id, n]) => <button key={id} onClick={() => criar(id)}>{n}</button>)}</div></Folha>}
      <Formularios />
      <Avisos />
    </div>
  )
}
