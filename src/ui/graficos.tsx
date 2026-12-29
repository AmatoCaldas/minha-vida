import { useState } from 'react'

export interface Coluna { rotulo: string; nome: string; valores: number[] }

/** Colunas por período. Tocar numa coluna mostra o valor dela na legenda. */
export function Colunas({ titulo, dados, formato, series }: { titulo: string; dados: Coluna[]; formato: (n: number) => string; series?: [string, string] }) {
  const [foco, setFoco] = useState<number | null>(null)
  const maior = Math.max(...dados.flatMap((d) => d.valores), 0)
  if (!maior) return <p className="aviso">{titulo}: ainda sem registros neste período.</p>
  const d = foco === null ? null : dados[foco]
  return (
    <figure className="grafico">
      <figcaption>
        <span aria-live="polite">{d ? `${d.nome}: ${d.valores.map((v, i) => (series ? `${series[i].toLowerCase()} ${formato(v)}` : formato(v))).join(', ')}` : titulo}</span>
        {series && <span className="legenda"><span>{series[0]}</span><span className="b">{series[1]}</span></span>}
      </figcaption>
      <div className="colunas">
        {dados.map((c, i) => (
          <button key={c.nome} aria-pressed={foco === i} aria-label={`${c.nome}: ${c.valores.map(formato).join(', ')}`} onClick={() => setFoco(foco === i ? null : i)} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)}>
            {c.valores.map((v, s) => <i key={s} className={s ? 'b' : ''} style={{ height: v > 0 ? `max(3px, ${(v / maior) * 100}%)` : 0 }} />)}
          </button>
        ))}
      </div>
      <div className="eixo" aria-hidden="true">{dados.map((c) => <span key={c.nome}>{c.rotulo}</span>)}</div>
    </figure>
  )
}

/** Barras horizontais já com nome e valor escritos: dispensam legenda e tabela. */
export function Barras({ dados, maximo, limite = 8 }: { dados: { nome: string; valor: number; texto: string }[]; maximo?: number; limite?: number }) {
  const [tudo, setTudo] = useState(false)
  const maior = maximo ?? Math.max(...dados.map((d) => d.valor), 0)
  return (
    <>
      <ul className="barras">
        {(tudo ? dados : dados.slice(0, limite)).map((d) => (
          <li key={d.nome}>
            <div className="topo"><span>{d.nome}</span><span className="leve num">{d.texto}</span></div>
            <div className="trilho" aria-hidden="true"><span style={{ width: `${maior ? Math.max(0, (d.valor / maior) * 100) : 0}%` }} /></div>
          </li>
        ))}
      </ul>
      {dados.length > limite && <button className="arquivo" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Mostrar todos (${dados.length})`}</button>}
    </>
  )
}
