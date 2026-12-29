import { useEffect, useMemo, useState } from 'react'
import { Arquivos, Imagem } from '../ui/arquivo'
import { avisar, Cabeca, confirmar, Icone, Secao, tentar, Vazio } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { ajustar, citacoes, excluir, listarVersoes, restaurar, salvar, useBanco } from '../dados/loja'
import { bd } from '../dados/banco'
import { achar, listar, type Banco, type Registro, type Versao } from '../dados/tipos'
import { colecao, type Campo, type Colecao } from '../modelo'
import { dataCurta, dinheiro, nomeDoMes, numero } from '../regras/formato'
import { hoje } from '../regras/datas'
import { ir, voltar } from '../rotas'
import { Especial, ExtrasDaLista } from './especiais'

export const recentes = (a: Registro, b: Registro) =>
  String(b.dados.data ?? '').localeCompare(String(a.dados.data ?? '')) || b.criadoEm - a.criadoEm
export const ordenar = (c: Colecao, rs: readonly Registro[]) => [...rs].sort(c.ordem ?? recentes)
const estaFeito = (c: Colecao, r: Registro) => !!c.concluir && r.dados[c.concluir.campo] === c.concluir.feito

export function LinhaRegistro({ r, banco }: { r: Registro; banco: Banco }) {
  const c = colecao(r.colecao)
  const feito = estaFeito(c, r)
  const titulo = c.titulo(r.dados, banco)
  const alternar = () => {
    const { campo, quando, feito: sim, aberto } = c.concluir!
    return tentar(() => ajustar(r, { [campo]: feito ? aberto : sim, ...(quando ? { [quando]: feito ? undefined : hoje() } : {}) }))
  }
  const valor = c.valor?.(r.dados, banco)
  return (
    <li className={feito && c.id !== 'despesas' ? 'feito' : ''}>
      {c.concluir && <button className="marcar" aria-pressed={feito} aria-label={`${feito ? 'Reabrir' : 'Concluir'} ${titulo}`} onClick={alternar} />}
      <a className="corpo" href={`#/r/${r.id}`}>
        <div className="texto"><div className="t">{titulo}</div><div className="s">{c.detalhe?.(r.dados, banco)}</div></div>
        {valor && <div className="v num">{valor}</div>}
      </a>
    </li>
  )
}

const PAGINA = 40
export function ListaRegistros({ registros, banco }: { registros: readonly Registro[]; banco: Banco }) {
  const [ate, setAte] = useState(PAGINA)
  return (
    <>
      <ul className="itens">{registros.slice(0, ate).map((r) => <LinhaRegistro key={r.id} r={r} banco={banco} />)}</ul>
      {registros.length > ate && <button className="arquivo" onClick={() => setAte(ate + PAGINA)}>Mostrar mais ({registros.length - ate})</button>}
    </>
  )
}

function Estante({ c, registros, banco }: { c: Colecao; registros: readonly Registro[]; banco: Banco }) {
  return (
    <div className="estante">
      {registros.map((r) => {
        const titulo = c.titulo(r.dados, banco)
        const capa = r.dados[c.capa!]
        return (
          <a key={r.id} href={`#/r/${r.id}`}>
            <div className="capa">{capa ? <Imagem arquivo={capa} alt="" /> : titulo}</div>
            {capa ? titulo : r.dados.autor ?? r.dados.diretor}
            <div className="leve">{c.valor?.(r.dados, banco)}</div>
          </a>
        )
      })}
    </div>
  )
}

const ABERTAS = 'Em aberto'
export function TelaLista({ id }: { id: string }) {
  const banco = useBanco()
  const c = colecao(id)
  const todos = listar(banco, id)
  // Listas de "a fazer" abrem mostrando só o que falta.
  const temAbertas = !!c.concluir && c.agrupar === c.concluir.campo
  const [filtro, setFiltro] = useState(temAbertas ? ABERTAS : '')
  const grupos = useMemo(() => {
    if (!c.agrupar) return []
    const campo = c.campos.find((f) => f.id === c.agrupar)
    const usados = new Set(todos.map((r) => r.dados[c.agrupar!]).filter(Boolean))
    return [...new Set([...(campo?.opcoes ?? []), ...usados])].filter((g) => usados.has(g))
  }, [c, todos])
  const visiveis = ordenar(c, todos.filter((r) =>
    !filtro ? true
    : filtro === ABERTAS ? !estaFeito(c, r) && r.dados.status !== 'Cancelada'
    : filtro === 'Favoritos' ? r.dados.favorito
    : r.dados[c.agrupar!] === filtro))
  const criar = () => abrirFormulario({ colecao: id })
  const temFavoritos = todos.some((r) => r.dados.favorito)
  const opcoes = [...(temAbertas ? [ABERTAS] : []), ...(temFavoritos ? ['Favoritos'] : []), ...grupos]
  return (
    <>
      <Cabeca titulo={c.plural} />
      <button className="botao" onClick={criar}><Icone nome="mais" tamanho={18} />{c.feminino ? 'Nova' : 'Novo'} {c.nome.toLowerCase().replace(/\b(oab|tcc)\b/g, (s) => s.toUpperCase())}</button>
      <ExtrasDaLista id={id} banco={banco} />
      {opcoes.length > 1 && (
        <div className="filtros" style={{ marginTop: 16 }}>
          <button className="ficha" aria-pressed={!filtro} onClick={() => setFiltro('')}>Tudo</button>
          {opcoes.map((g) => <button key={g} className="ficha" aria-pressed={filtro === g} onClick={() => setFiltro(g)}>{g}</button>)}
        </div>
      )}
      {!todos.length ? <Vazio texto={c.vazio} />
        : !visiveis.length ? <p className="vazio">Nada em “{filtro}”.</p>
        : c.capa ? <Estante c={c} registros={visiveis} banco={banco} />
        : <ListaRegistros key={filtro} registros={visiveis} banco={banco} />}
    </>
  )
}

const vazio = (v: unknown) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length)

function ValorCampo({ c, r, banco }: { c: Campo; r: Registro; banco: Banco }) {
  const v = r.dados[c.id]
  switch (c.tipo) {
    case 'data': return dataCurta(v)
    case 'mes': return nomeDoMes(v)
    case 'dinheiro': return dinheiro(v)
    case 'numero': return numero(v)
    case 'sim': return 'Sim'
    case 'nota': return <span aria-label={`${v} de 5`}>{'★'.repeat(v)}</span>
    case 'link': return /^https?:\/\//i.test(v) ? <a href={v} target="_blank" rel="noopener noreferrer">{v}</a> : v
    case 'imagem': return <div className="fotos"><Imagem arquivo={v} alt={c.rotulo} /></div>
    case 'arquivos': return <Arquivos lista={v} />
    case 'ref': case 'refs': {
      const alvos = [v].flat().map((id: string) => achar(banco, c.ref!, id)).filter((x): x is Registro => !!x)
      return alvos.length ? alvos.map((a, i) => <span key={a.id}>{i > 0 && ', '}<a href={`#/r/${a.id}`}>{colecao(a.colecao).titulo(a.dados, banco)}</a></span>) : <span className="leve">Registro excluído</span>
    }
    case 'lista': return (
      <ul className="checagem">
        {(v as { texto: string; feito?: boolean }[]).map((x, i) => (
          <li key={i}>
            <button className="marcar" aria-pressed={!!x.feito} aria-label={x.texto} onClick={() => tentar(() => ajustar(r, { [c.id]: v.map((y: object, j: number) => (j === i ? { ...y, feito: !x.feito } : y)) }))} />
            <span className={x.feito ? 'feito' : ''}>{x.texto}</span>
          </li>
        ))}
      </ul>
    )
    case 'itens': return (
      <ul style={{ paddingLeft: 18 }}>
        {(v as Record<string, unknown>[]).map((item, i) => (
          <li key={i}>
            {c.subcampos!.filter((s) => !vazio(item[s.id])).map((s, j) => {
              const x = item[s.id]
              const t = s.tipo === 'ref' ? (() => { const a = achar(banco, s.ref!, x); return a ? colecao(a.colecao).titulo(a.dados, banco) : '' })() : s.tipo === 'dinheiro' ? dinheiro(x as number) : s.tipo === 'numero' ? `${numero(x as number)}${/\((\w+)\)/.exec(s.rotulo)?.[1] ? ` ${/\((\w+)\)/.exec(s.rotulo)![1]} de ${s.rotulo.replace(/ \(.*/, '').toLowerCase()}` : ''}` : String(x)
              return <span key={s.id}>{j > 0 && ', '}{t}</span>
            })}
          </li>
        ))}
      </ul>
    )
    default: return v
  }
}

export function TelaRegistro({ id }: { id: string }) {
  const banco = useBanco()
  const r = useMemo(() => Object.values(banco).flat().find((x) => x.id === id), [banco, id])
  if (!r) return <><Cabeca titulo="Não encontrado" /><p>Este registro foi excluído. Se foi sem querer, ele está na <a href="#/lixeira">lixeira</a>.</p></>
  const c = colecao(r.colecao)
  const campos = c.campos.filter((f) => !vazio(r.dados[f.id]) && (!f.visivel || f.visivel(r.dados)) && f.id !== c.capa)
  const titulo = c.titulo(r.dados, banco)
  const apagar = async () => {
    if (!(await confirmar('Mover para a lixeira?', `“${titulo.slice(0, 80)}” sai das listas, junto com o que existe só dentro dele. Dá para restaurar depois.`, 'Mover para a lixeira'))) return
    await tentar(async () => {
      await excluir(r)
      voltar()
      const lixo = await bd.registros.get(r.id)
      avisar('Movido para a lixeira.', { nome: 'Desfazer', fazer: () => void tentar(() => restaurar(lixo!)) })
    })
  }
  // A cópia só existe depois de salvar: cancelar não pode deixar um gasto em dobro.
  const duplicar = () => {
    const { concluidos: _, historico: __, feitas: ___, captura: ____, fonte: _____, ...dados } = r.dados
    abrirFormulario({ colecao: r.colecao, copiaDe: r.id, iniciais: dados, aoSalvar: (novo) => ir(`r/${novo.id}`) })
  }
  return (
    <>
      <Cabeca titulo={titulo.length > 90 ? c.nome : titulo} numeral={titulo.length > 90 ? undefined : c.nome} />
      {c.capa && r.dados[c.capa] && <div className="capa" style={{ width: 130 }}><Imagem arquivo={r.dados[c.capa]} alt={`Capa de ${titulo}`} /></div>}
      <Especial r={r} banco={banco} />
      <dl className="campos">
        {campos.map((f) => <div key={f.id} className={f.tipo === 'longo' ? 'longo' : ''}><dt>{f.rotulo}</dt><dd><ValorCampo c={f} r={r} banco={banco} /></dd></div>)}
      </dl>
      <div className="linha-botoes">
        <button className="botao" onClick={() => abrirFormulario({ colecao: r.colecao, registro: r })}>Editar</button>
        <button className="botao leve-b" onClick={duplicar}>Duplicar</button>
        <button className="botao leve-b" onClick={apagar}>Excluir</button>
      </div>
      {(c.filhos ?? []).map((f) => {
        const alvo = colecao(f.colecao)
        const filhos = ordenar(alvo, listar(banco, f.colecao).filter((x) => x.dados[f.campo] === r.id))
        const area = alvo.id === 'tarefas' ? { area: { materia: 'Acadêmico', etapaTcc: 'Acadêmico', projeto: 'Projetos', viagem: 'Viagens' }[f.campo] } : alvo.id === 'sessoes' && f.campo === 'materia' ? { contexto: 'Faculdade' } : {}
        return (
          <Secao key={f.colecao + f.campo} titulo={alvo.plural} acao={<button onClick={() => abrirFormulario({ colecao: f.colecao, iniciais: { [f.campo]: r.id, ...area, ...proximoNumero(alvo, filhos) } })}>Incluir</button>}>
            {filhos.length ? <ListaRegistros registros={filhos} banco={banco} /> : <p className="vazio">{alvo.vazio}</p>}
          </Secao>
        )
      })}
      <Citado r={r} c={c} banco={banco} />
      <Historico r={r} c={c} />
    </>
  )
}

const proximoNumero = (c: Colecao, filhos: readonly Registro[]) =>
  c.id === 'capitulos' ? { numero: Math.max(0, ...filhos.map((f) => f.dados.numero ?? 0)) + 1 } : {}

/** Outros registros que citam este e não aparecem nas seções acima. */
function Citado({ r, c, banco }: { r: Registro; c: Colecao; banco: Banco }) {
  const ja = new Set((c.filhos ?? []).map((f) => f.colecao))
  const outros = citacoes(banco, r).filter((x) => !ja.has(x.colecao)).sort(recentes)
  return outros.length ? <Secao titulo="Onde aparece"><ListaRegistros registros={outros} banco={banco} /></Secao> : null
}

function Historico({ r, c }: { r: Registro; c: Colecao }) {
  const [versoes, setVersoes] = useState<Versao[]>([])
  const banco = useBanco()
  useEffect(() => { listarVersoes(r.id).then(setVersoes, console.error) }, [r])
  if (!versoes.length) return null
  const quando = (ms: number) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  return (
    <details className="secao">
      <summary>Histórico de alterações ({versoes.length})</summary>
      <ul className="itens">
        {versoes.slice(0, 30).map((v, i) => {
          const depois = versoes[i - 1]?.dados ?? r.dados
          const mudou = c.campos.filter((f) => JSON.stringify(v.dados[f.id]) !== JSON.stringify(depois[f.id])).map((f) => f.rotulo.toLowerCase())
          return (
            <li key={v.chave}>
              <div className="corpo"><div className="texto"><div className="t">Versão de {quando(v.em)}</div><div className="s">Depois mudou: {mudou.join(', ') || 'marcações'}</div></div></div>
              <button className="arquivo" onClick={async () => {
                if (await confirmar('Voltar a esta versão?', `“${c.titulo(v.dados, banco).slice(0, 80)}” volta a ser como em ${quando(v.em)}. A versão atual continua no histórico.`, 'Voltar a esta versão')) await tentar(() => salvar(r.colecao, v.dados, r.id), 'Versão recuperada.')
              }}>Recuperar</button>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
