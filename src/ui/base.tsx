import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react'
import { voltar } from '../rotas'
import { porcento } from '../regras/formato'

const TRACOS = {
  hoje: 'M4 19V8l8-5 8 5v11M9 19v-6h6v6',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  mais: 'M12 5v14M5 12h14',
  indice: 'M4 6h10M4 12h10M4 18h10M19 6h1M19 12h1M19 18h1',
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5',
  esquerda: 'M15 5l-7 7 7 7',
  direita: 'M9 5l7 7-7 7',
  anexo: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7',
} as const

export const Icone = ({ nome, tamanho = 22 }: { nome: keyof typeof TRACOS; tamanho?: number }) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={TRACOS[nome]} />
  </svg>
)

export function Cabeca({ titulo, numeral, texto, semVoltar }: { titulo: ReactNode; numeral?: string; texto?: ReactNode; semVoltar?: boolean }) {
  return (
    <header className="cabeca">
      {!semVoltar && <button className="voltar" onClick={voltar}><Icone nome="esquerda" tamanho={18} />Voltar</button>}
      {numeral && <div className="numeral">{numeral}</div>}
      <h1>{titulo}</h1>
      {texto && <p className="leve">{texto}</p>}
    </header>
  )
}

export const Secao = ({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) => (
  <section className="secao">
    <header><h2>{titulo}</h2>{acao}</header>
    {children}
  </section>
)

export const Vazio = ({ texto, children }: { texto: string; children?: ReactNode }) => (
  <div className="vazio"><em>{texto}</em>{children}</div>
)

export const Trilho = ({ fracao, rotulo }: { fracao: number; rotulo: string }) => {
  const f = Math.min(1, Math.max(0, fracao || 0))
  return (
    <div className="trilho" role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
      <span style={{ width: porcento(f) }} />
    </div>
  )
}

export const Progresso = ({ nome, valor, fracao, href }: { nome: string; valor: string; fracao: number; href?: string }) => {
  const corpo = (
    <>
      <div className="topo"><span>{nome}</span><span className="leve num">{valor}</span></div>
      <Trilho fracao={fracao} rotulo={nome} />
    </>
  )
  return href ? <a className="progresso" href={href}>{corpo}</a> : <div className="progresso">{corpo}</div>
}

export type Numero = [rotulo: string, valor: ReactNode, nota?: ReactNode]
export const Numeros = ({ lista }: { lista: (Numero | false | undefined | null)[] }) => (
  <dl className="numeros">
    {lista.filter((x): x is Numero => !!x).map(([rotulo, valor, nota]) => (
      <div key={rotulo}><dt>{rotulo}</dt><dd className="num">{valor}{nota && <small>{nota}</small>}</dd></div>
    ))}
  </dl>
)

export function Folha({ titulo, aoFechar, children, cheia, acao }: { titulo: string; aoFechar: () => void; children: ReactNode; cheia?: boolean; acao?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref} className={`folha${cheia ? ' cheia' : ''}`} aria-label={titulo}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); aoFechar() } }}
      onClick={(e) => { if (e.target === ref.current && !cheia) aoFechar() }}
    >
      <header>
        <button type="button" onClick={aoFechar}>{acao ? 'Cancelar' : 'Fechar'}</button>
        <h3>{titulo}</h3>
        {acao ?? <span style={{ width: 50 }} />}
      </header>
      <div className="rolagem">{children}</div>
    </dialog>
  )
}

/** Estado mínimo compartilhado para recados e confirmações, sem biblioteca. */
function caixa<T>(inicial: T) {
  let valor = inicial
  const ouvintes = new Set<() => void>()
  const obter = () => valor
  return {
    obter,
    definir: (v: T) => { valor = v; ouvintes.forEach((f) => f()) },
    usar: () => useSyncExternalStore((f) => { ouvintes.add(f); return () => void ouvintes.delete(f) }, obter),
  }
}
export { caixa }

interface Recado { texto: string; acao?: { nome: string; fazer: () => void } }
const recado = caixa<Recado | null>(null)
let relogio: ReturnType<typeof setTimeout>
export function avisar(texto: string, acao?: Recado['acao']) {
  clearTimeout(relogio)
  recado.definir({ texto, acao })
  relogio = setTimeout(() => recado.definir(null), acao ? 7000 : 3500)
}
/** Executa uma ação e conta o que deu errado, em vez de falhar em silêncio. */
export async function tentar(acao: () => Promise<unknown>, sucesso?: string): Promise<boolean> {
  try {
    await acao()
    if (sucesso) avisar(sucesso)
    return true
  } catch (e) {
    console.error(e)
    const cheio = e instanceof Error && /quota/i.test(e.name + e.message)
    avisar(cheio ? 'O iPhone está sem espaço para guardar isto. Libere espaço e tente de novo.' : e instanceof Error && e.message ? e.message : 'Não foi possível concluir.')
    return false
  }
}

interface Pergunta { titulo: string; texto: string; sim: string; responder: (v: boolean) => void }
const pergunta = caixa<Pergunta | null>(null)
export const confirmar = (titulo: string, texto: string, sim: string): Promise<boolean> =>
  new Promise((ok) => pergunta.definir({ titulo, texto, sim, responder: (v) => { pergunta.definir(null); ok(v) } }))

export function Avisos() {
  const r = recado.usar()
  const caixaRecado = useRef<HTMLDivElement>(null)
  // Popover fica na mesma camada dos diálogos; reabrir a cada recado o põe por cima do formulário.
  useEffect(() => {
    const el = caixaRecado.current
    if (el?.isConnected) el.showPopover?.()
  }, [r])
  const p = pergunta.usar()
  return (
    <>
      <div role="status" aria-live="polite">
        {r && (
          <div className="recado" key={r.texto} ref={caixaRecado} popover="manual">
            <span>{r.texto}</span>
            {r.acao && <button onClick={() => { r.acao!.fazer(); recado.definir(null) }}>{r.acao.nome}</button>}
          </div>
        )}
      </div>
      {p && (
        <Folha titulo={p.titulo} aoFechar={() => p.responder(false)}>
          <p style={{ marginBottom: 20 }}>{p.texto}</p>
          <button className="botao largo" onClick={() => p.responder(true)}>{p.sim}</button>
        </Folha>
      )}
    </>
  )
}
