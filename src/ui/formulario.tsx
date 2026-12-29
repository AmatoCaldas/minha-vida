import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { guardarArquivo } from '../dados/arquivos'
import { obterBanco, salvar, useBanco } from '../dados/loja'
import { achar, listar, type Banco, type Dados, type RefArquivo, type Registro } from '../dados/tipos'
import { colecao, type Campo, type Colecao } from '../modelo'
import { lerNumero } from '../regras/formato'
import { dadosIniciais, validar } from '../regras/validacao'
import { Imagem } from './arquivo'
import { avisar, caixa, confirmar, Folha, tentar } from './base'

interface Pedido { chave: number; colecao: string; registro?: Registro; iniciais?: Dados; /** Id do registro copiado: a cópia tem rascunho próprio. */ copiaDe?: string; aoSalvar?: (r: Registro) => void }
/** Pilha: dá para criar uma conta no meio do cadastro de uma despesa e voltar. */
const pilha = caixa<readonly Pedido[]>([])
let contador = 0
export const abrirFormulario = (p: Omit<Pedido, 'chave'>) => pilha.definir([...pilha.obter(), { ...p, chave: ++contador }])
const fechar = (chave: number) => pilha.definir(pilha.obter().filter((p) => p.chave !== chave))
export const Formularios = () => <>{pilha.usar().map((p) => <Formulario key={p.chave} pedido={p} />)}</>

/** Anexos sendo gravados: enquanto houver algum, não dá para salvar sem ele. */
const anexando = caixa(0)

const chaveRascunho = (p: Pedido) => `rascunho:${p.colecao}:${p.registro?.id ?? (p.copiaDe ? `copia-${p.copiaDe}` : 'novo')}`
function lerRascunho(p: Pedido): Dados | null {
  try {
    const r = JSON.parse(localStorage.getItem(chaveRascunho(p)) ?? 'null')
    // Rascunho de edição só vale se o registro não mudou desde então.
    return r && r.base === (p.registro?.atualizadoEm ?? 0) ? r.dados : null
  } catch {
    return null
  }
}

function Formulario({ pedido }: { pedido: Pedido }) {
  const col = colecao(pedido.colecao)
  const banco = useBanco()
  const original = useMemo(() => pedido.registro?.dados ?? dadosIniciais(col, pedido.iniciais), [pedido, col])
  const rascunho = useMemo(() => lerRascunho(pedido), [pedido])
  const [dados, setDados] = useState<Dados>(rascunho ? { ...rascunho, ...pedido.iniciais } : original)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)
  const ocupado = anexando.usar() > 0 || salvando
  const mudou = dados !== original
  const chave = chaveRascunho(pedido)

  useEffect(() => {
    if (!mudou) return
    try {
      localStorage.setItem(chave, JSON.stringify({ base: pedido.registro?.atualizadoEm ?? 0, dados }))
    } catch {
      // Sem espaço para rascunho: o botão Salvar continua sendo o caminho seguro.
    }
  }, [dados, mudou, chave, pedido])

  /** `v` pode ser uma função do valor atual, para quem termina depois (ex.: anexos). */
  const mudar = (id: string, v: unknown) => {
    setDados((d) => {
      const novo = { ...d, [id]: typeof v === 'function' ? v(d[id]) : v }
      return col.aoMudar ? { ...novo, ...col.aoMudar(id, novo, obterBanco()) } : novo
    })
    setErros(({ [id]: _, ...resto }) => resto)
  }
  const sair = async () => {
    if (mudou && !(await confirmar('Descartar o que escreveu?', 'O que ainda não foi salvo neste formulário será perdido.', 'Descartar'))) return
    localStorage.removeItem(chave)
    fechar(pedido.chave)
  }
  const enviar = async () => {
    const e = validar(col, dados, obterBanco(), pedido.registro?.id)
    setErros(e)
    const primeiro = col.campos.find((c) => e[c.id])
    if (primeiro) {
      document.querySelector(`dialog:last-of-type [data-campo="${primeiro.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    setSalvando(true)
    const ok = await tentar(async () => {
      const r = await salvar(col.id, limpar(col, dados), pedido.registro?.id)
      localStorage.removeItem(chave)
      fechar(pedido.chave)
      pedido.aoSalvar?.(r)
    })
    if (ok) avisar(`${col.nome} ${col.feminino ? 'salva' : 'salvo'}.`)
    else setSalvando(false)
  }

  return (
    <Folha titulo={pedido.registro ? 'Editar' : col.nome} cheia aoFechar={sair} acao={<button type="button" className="forte" onClick={enviar} disabled={ocupado}>Salvar</button>}>
      {rascunho && <p className="aviso" style={{ marginBottom: 16 }}>Recuperamos o que você tinha começado a escrever.</p>}
      {!!Object.keys(erros).length && <p className="erro" role="alert" style={{ marginBottom: 16 }}>Confira os campos marcados.</p>}
      {col.campos.filter((c) => !c.visivel || c.visivel(dados)).map((c) => (
        <CampoForm key={c.id} campo={c} valor={dados[c.id]} dados={dados} banco={banco} colecao={col} erro={erros[c.id]} mudar={(v) => mudar(c.id, v)} />
      ))}
      <button type="button" className="botao largo" onClick={enviar} disabled={ocupado}>Salvar</button>
    </Folha>
  )
}

/** Tira espaços sobrando e campos vazios antes de gravar. */
const limpar = (_: Colecao, d: Dados): Dados =>
  Object.fromEntries(
    Object.entries(d)
      .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v] as const)
      .filter(([, v]) => v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)),
  )

interface PropsCampo { campo: Campo; valor: any; dados: Dados; banco: Banco; colecao?: Colecao; erro?: string; mudar: (v: unknown) => void }

function CampoForm(p: PropsCampo) {
  const id = useId()
  const { campo: c, valor, erro, mudar } = p
  if (c.tipo === 'sim') {
    return (
      <div data-campo={c.id} className="campo chave">
        <div><label htmlFor={id}>{c.rotulo}</label>{c.dica && <p className="dica">{c.dica}</p>}</div>
        <button id={id} type="button" role="switch" aria-checked={!!valor} className="chavinha" onClick={() => mudar(!valor)} />
      </div>
    )
  }
  const composto = ['nota', 'refs', 'lista', 'itens', 'arquivos', 'imagem'].includes(c.tipo) || (c.tipo === 'opcao' && usaFichas(c))
  return (
    <div data-campo={c.id} className="campo" {...(composto ? { role: 'group', 'aria-label': c.rotulo } : {})}>
      {composto ? <span className="rotulo">{c.rotulo}</span> : <label htmlFor={id}>{c.rotulo}</label>}
      <Entrada {...p} id={id} />
      {c.dica && <p className="dica">{c.dica}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </div>
  )
}

const usaFichas = (c: Campo) => !c.aberta && (c.opcoes?.length ?? 0) <= 5

function Entrada({ campo: c, valor, dados, banco, colecao: col, erro, mudar, id }: PropsCampo & { id: string }) {
  const comum = { id, 'aria-invalid': !!erro }
  const texto = (tipo: string, extra = {}) => <input {...comum} type={tipo} value={valor ?? ''} onChange={(e) => mudar(e.target.value)} {...extra} />
  switch (c.tipo) {
    case 'longo': return <textarea {...comum} rows={4} value={valor ?? ''} onChange={(e) => mudar(e.target.value)} />
    case 'data': return texto('date')
    case 'mes': return texto('month')
    case 'hora': return texto('time')
    case 'link': return texto('url', { inputMode: 'url', placeholder: 'https://', autoCapitalize: 'none' })
    case 'numero': return <EntradaNumero {...comum} valor={valor} mudar={mudar} />
    case 'dinheiro': return <EntradaNumero {...comum} valor={valor} mudar={mudar} centavos />
    case 'opcao': return <Opcao campo={c} valor={valor} mudar={mudar} banco={banco} colecao={col} comum={comum} />
    case 'nota': return (
      <div className="estrelas">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={n <= (valor ?? 0) ? 'cheia' : ''} aria-label={`${n} de 5`} aria-pressed={valor === n} onClick={() => mudar(valor === n ? undefined : n)}>★</button>)}
      </div>
    )
    case 'ref': {
      const alvo = colecao(c.ref!)
      const filtro = c.refFiltro
      const opcoes = listar(banco, alvo.id)
        .filter((r) => r.id === valor || (!r.dados.arquivada && !r.dados.arquivado && (!filtro || r.dados[filtro.campo] === dados[filtro.igual])))
        .map((r) => [r.id, alvo.titulo(r.dados, banco)] as const)
        .sort((x, y) => x[1].localeCompare(y[1], 'pt-BR'))
      const iniciais = filtro ? { [filtro.campo]: dados[filtro.igual] } : undefined
      return (
        <div className="com-botao">
          <select {...comum} value={valor ?? ''} onChange={(e) => mudar(e.target.value || undefined)}>
            <option value="">{opcoes.length ? 'Escolher…' : `Nada cadastrado ainda`}</option>
            {opcoes.map(([v, t]) => <option key={v} value={v}>{t.slice(0, 80)}</option>)}
          </select>
          <button type="button" aria-label={`Criar ${alvo.nome.toLowerCase()}`} onClick={() => abrirFormulario({ colecao: alvo.id, iniciais, aoSalvar: (r) => mudar(r.id) })}>{alvo.feminino ? 'Nova' : 'Novo'}</button>
        </div>
      )
    }
    case 'refs': {
      const alvo = colecao(c.ref!)
      const atuais: string[] = valor ?? []
      const filtro = c.refFiltro
      const opcoes = listar(banco, alvo.id).filter((r) => !filtro || r.dados[filtro.campo] === dados[filtro.igual])
      if (!opcoes.length) return <p className="leve">Nada cadastrado ainda.</p>
      return (
        <div className="fichas">
          {opcoes.map((r) => {
            const tem = atuais.includes(r.id)
            return <button key={r.id} type="button" className="ficha" aria-pressed={tem} onClick={() => mudar(tem ? atuais.filter((x) => x !== r.id) : [...atuais, r.id])}>{alvo.titulo(r.dados, banco)}</button>
          })}
        </div>
      )
    }
    case 'lista': return <Lista valor={valor ?? []} mudar={mudar} />
    case 'itens': return <Itens campo={c} valor={valor ?? []} mudar={mudar} banco={banco} />
    case 'imagem': return <Anexar valor={valor ? [valor] : []} mudar={(f) => mudar((v?: RefArquivo) => f(v ? [v] : []).at(-1))} unico />
    case 'arquivos': return <Anexar valor={valor ?? []} mudar={(f) => mudar((v?: RefArquivo[]) => f(v ?? []))} />
    default: return texto('text')
  }
}

function EntradaNumero({ valor, mudar, centavos, ...comum }: { valor?: unknown; mudar: (v: unknown) => void; centavos?: boolean; id: string }) {
  const mostrar = (v: unknown) =>
    typeof v !== 'number' ? String(v ?? '') : centavos ? (v / 100).toFixed(2).replace('.', ',') : String(v).replace('.', ',')
  const [texto, setTexto] = useState(mostrar(valor))
  const enviado = useRef(valor)
  // Valor trocado por fora (ex.: item copiado dos favoritos): atualiza o texto.
  useEffect(() => {
    if (valor === enviado.current) return
    enviado.current = valor
    setTexto(mostrar(valor))
  })
  return (
    <input {...comum} type="text" inputMode="decimal" autoComplete="off" placeholder={centavos ? '0,00' : undefined} value={texto}
      onChange={(e) => {
        const t = e.target.value
        setTexto(t)
        const n = lerNumero(t)
        // Texto que não é número segue como texto, para a validação apontar o erro.
        enviado.current = !t.trim() ? undefined : n === null ? t : centavos ? Math.round(n * 100) : n
        mudar(enviado.current)
      }} />
  )
}

const OUTRA = '__outra'
function Opcao({ campo: c, valor, mudar, banco, colecao: col, comum }: { campo: Campo; valor?: string; mudar: (v: unknown) => void; banco: Banco; colecao?: Colecao; comum: { id: string } }) {
  const [criando, setCriando] = useState(false)
  if (usaFichas(c)) {
    return <div className="fichas">{c.opcoes!.map((o) => <button key={o} type="button" className="ficha" aria-pressed={valor === o} onClick={() => mudar(valor === o && !c.obrigatorio ? undefined : o)}>{o}</button>)}</div>
  }
  if (criando) {
    return (
      <div className="com-botao">
        <input {...comum} autoFocus value={valor ?? ''} placeholder="Nome da nova opção" onChange={(e) => mudar(e.target.value)} />
        <button type="button" onClick={() => setCriando(false)}>Pronto</button>
      </div>
    )
  }
  // Opções criadas pela pessoa são as que já aparecem nos registros dela.
  const usadas = c.aberta && col ? listar(banco, col.id).map((r) => r.dados[c.id]).filter(Boolean) : []
  const opcoes = [...new Set([...(c.opcoes ?? []), ...usadas, ...(valor ? [valor] : [])])]
  return (
    <select {...comum} value={valor ?? ''} onChange={(e) => (e.target.value === OUTRA ? (setCriando(true), mudar('')) : mudar(e.target.value || undefined))}>
      <option value="">Escolher…</option>
      {opcoes.map((o) => <option key={o}>{o}</option>)}
      {c.aberta && <option value={OUTRA}>Criar outra…</option>}
    </select>
  )
}

/** "João 1-21" vira 21 itens; qualquer outro texto vira um só. */
export function expandir(texto: string): string[] {
  const m = /^(.*\S)\s+(\d+)\s*[-–a]\s*(\d+)$/.exec(texto.trim())
  const [de, ate] = m ? [Number(m[2]), Number(m[3])] : [0, 0]
  return m && ate > de && ate - de < 200 ? Array.from({ length: ate - de + 1 }, (_, i) => `${m[1]} ${de + i}`) : [texto.trim()]
}

function Lista({ valor, mudar }: { valor: { texto: string; feito?: boolean }[]; mudar: (v: unknown) => void }) {
  const [novo, setNovo] = useState('')
  const incluir = () => {
    if (!novo.trim()) return
    mudar([...valor, ...expandir(novo).map((texto) => ({ texto, feito: false }))])
    setNovo('')
  }
  return (
    <>
      <ul className="checagem">
        {valor.map((x, i) => (
          <li key={i}>
            <input value={x.texto} aria-label={`Item ${i + 1}`} onChange={(e) => mudar(valor.map((y, j) => (j === i ? { ...y, texto: e.target.value } : y)))} />
            <button type="button" className="leve" style={{ minHeight: 44 }} onClick={() => mudar(valor.filter((_, j) => j !== i))}>Tirar</button>
          </li>
        ))}
      </ul>
      <div className="com-botao" style={{ marginTop: 6 }}>
        <input value={novo} placeholder="Novo item" aria-label="Novo item" onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), incluir())} />
        <button type="button" onClick={incluir}>Incluir</button>
      </div>
    </>
  )
}

function Itens({ campo: c, valor, mudar, banco }: { campo: Campo; valor: Dados[]; mudar: (v: unknown) => void; banco: Banco }) {
  const modelos = c.modelo ? listar(banco, c.modelo) : []
  const padroes = Object.fromEntries((c.subcampos ?? []).filter((s) => s.padrao !== undefined).map((s) => [s.id, s.padrao]))
  return (
    <>
      {valor.map((item, i) => (
        <div key={i} className="subitem">
          <div className="grade">
            {c.subcampos!.map((s) => (
              <CampoForm key={s.id} campo={s} valor={item[s.id]} dados={item} banco={banco} mudar={(v) => mudar(valor.map((x, j) => (j === i ? { ...x, [s.id]: v } : x)))} />
            ))}
          </div>
          <button type="button" className="arquivo" onClick={() => mudar(valor.filter((_, j) => j !== i))}>Tirar este item</button>
        </div>
      ))}
      {!!modelos.length && (
        <select aria-label="Incluir dos favoritos" value="" onChange={(e) => { const m = achar(banco, c.modelo!, e.target.value); if (m) mudar([...valor, { ...m.dados }]) }} style={{ marginBottom: 8 }}>
          <option value="">Incluir dos favoritos…</option>
          {modelos.map((m) => <option key={m.id} value={m.id}>{colecao(c.modelo!).titulo(m.dados, banco)}</option>)}
        </select>
      )}
      <button type="button" className="botao leve-b" onClick={() => mudar([...valor, padroes])}>Incluir item</button>
    </>
  )
}

function Anexar({ valor, mudar, unico }: { valor: RefArquivo[]; mudar: (f: (atual: RefArquivo[]) => RefArquivo[]) => void; unico?: boolean }) {
  const [ocupado, setOcupado] = useState(false)
  const receber = async (lista: File[]) => {
    if (!lista.length) return
    setOcupado(true)
    anexando.definir(anexando.obter() + 1)
    const novos: RefArquivo[] = []
    await tentar(async () => { for (const f of lista) novos.push(await guardarArquivo(f)) })
    if (novos.length) mudar((atual) => [...atual, ...novos])
    anexando.definir(anexando.obter() - 1)
    setOcupado(false)
  }
  return (
    <>
      <div className="fotos" style={{ marginBottom: valor.length ? 8 : 0 }}>
        {valor.map((a) => (
          <div key={a.id}>
            {a.tipo.startsWith('image/') ? <Imagem arquivo={a} alt={a.nome} /> : <span className="leve">{a.nome}</span>}
            <button type="button" className="leve" style={{ minHeight: 40 }} onClick={() => mudar((atual) => atual.filter((x) => x.id !== a.id))}>Tirar</button>
          </div>
        ))}
      </div>
      <label className="botao leve-b">
        {ocupado ? 'Guardando…' : unico ? (valor.length ? 'Trocar imagem' : 'Escolher imagem') : 'Anexar'}
        <input type="file" className="oculto" accept={unico ? 'image/*' : undefined} multiple={!unico} disabled={ocupado} onChange={(e) => { /* Copia antes de limpar: a FileList esvazia junto com o campo. */ const arquivos = [...(e.target.files ?? [])]; e.target.value = ''; void receber(arquivos) }} />
      </label>
    </>
  )
}
