import { useMemo, useState } from 'react'
import { guardarCaptura, marcarVistas, vistosAteAgora } from '../dados/captura'
import { configurar, useBanco, useConfig } from '../dados/loja'
import { listar, type Banco } from '../dados/tipos'
import { CATEGORIAS_DESPESA } from '../modelo/financeiro'
import { SEM_CATEGORIA } from '../regras/captura/categorias'
import { conferir, destinoDe, type Destinos, type Escolha, type Item } from '../regras/captura/conferencia'
import { decodificar, type Extrato, interpretarExtrato, lerExtrato } from '../regras/captura/extrato'
import { lerNotificacoes, MARCA } from '../regras/captura/notificacoes'
import type { Movimento, TipoMovimento } from '../regras/captura/tipos'
import { dataCurta, dinheiro, plural, relativo } from '../regras/formato'
import { diasEntre, hoje } from '../regras/datas'
import { ir } from '../rotas'
import { avisar, Cabeca, caixa, Folha, Secao, tentar, Vazio } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'

interface Lote { movs: Movimento[]; extrato?: Extrato; cartao: boolean }
/** Fora do componente: abrir um registro e voltar não perde a conferência. */
const lote = caixa<Lote | null>(null)
const escolhas = caixa<Readonly<Record<string, Escolha>>>({})

const LIMITE = 5 * 1024 * 1024
const TIPOS: [TipoMovimento, string][] = [['compras', 'Cartão'], ['despesas', 'Conta'], ['entradas', 'Entrada'], ['pagamentos', 'Fatura']]

function abrir(texto: string) {
  const extrato = texto.includes(MARCA) ? null : lerExtrato(texto)
  const movs = extrato ? interpretarExtrato(extrato, extrato.cartao) : lerNotificacoes(texto)
  if (!movs.length && !extrato?.ilegiveis.length) throw new Error('Não encontrei nenhum lançamento aqui.')
  escolhas.definir({})
  lote.definir({ movs, cartao: extrato?.cartao ?? false, ...(extrato ? { extrato } : {}) })
}
async function receber(arquivo?: File) {
  if (!arquivo) return
  await tentar(async () => {
    if (arquivo.size > LIMITE) throw new Error('Arquivo grande demais para um extrato.')
    const texto = decodificar(await arquivo.arrayBuffer())
    if (texto.startsWith('%PDF')) throw new Error('PDF não dá para ler. No app do banco, exporte em OFX ou CSV.')
    if (texto.includes('\u0000')) throw new Error('Este arquivo não é de texto. Exporte o extrato em OFX ou CSV.')
    // Arquivo que não é extrato nem tem a marca do Atalhos viraria uma lista sem sentido.
    if (!texto.includes(MARCA) && !lerExtrato(texto)) throw new Error('Não reconheci este arquivo. Use o do Atalhos ou um extrato em OFX ou CSV.')
    abrir(texto)
  })
}

export function TelaCaptura() {
  const b = useBanco()
  const atual = lote.usar()
  if (!listar(b, 'contas').length) {
    return <><Cabeca titulo="Trazer gastos" /><Vazio texto="Antes, cadastre a conta de onde o dinheiro sai."><button className="botao" onClick={() => abrirFormulario({ colecao: 'contas' })}>Cadastrar conta</button></Vazio></>
  }
  return atual ? <Conferir atual={atual} b={b} /> : <Escolher />
}

function Escolher() {
  const [colando, setColando] = useState(false)
  const [texto, setTexto] = useState('')
  const entrada = (rotulo: string, classe: string, aceita?: string) => (
    <label className={classe}>{rotulo}<input type="file" className="oculto" accept={aceita} onChange={(e) => { void receber(e.target.files?.[0]); e.target.value = '' }} /></label>
  )
  return (
    <>
      <Cabeca titulo="Trazer gastos" texto="O app lê o arquivo aqui mesmo. Nada sai do seu iPhone." />
      <Secao titulo="Avisos do banco">
        <p style={{ margin: '14px 0' }}>Escolha o arquivo <b>gastos.txt</b> que o Atalhos vai preenchendo. O que já entrou não se repete.</p>
        {entrada('Escolher gastos.txt', 'botao largo', '.txt,text/plain')}
        <a className="arquivo" href="#/trazer/guia">Como ligar a captura no iPhone</a>
      </Secao>
      <Secao titulo="Extrato do mês">
        <p style={{ margin: '14px 0' }}>No app do banco, exporte o extrato ou a fatura em OFX ou CSV. Serve para achar o que os avisos não pegaram.</p>
        {entrada('Escolher extrato', 'botao leve-b largo')}
      </Secao>
      <Secao titulo="Um aviso só">
        <button className="arquivo" onClick={() => setColando(true)}>Colar o texto de uma notificação ou SMS</button>
      </Secao>
      {colando && (
        <Folha titulo="Colar texto" aoFechar={() => setColando(false)}>
          <div className="campo"><label htmlFor="colado">Um aviso por linha</label><textarea id="colado" rows={5} value={texto} placeholder="Compra de R$ 45,90 aprovada em Padaria" onChange={(e) => setTexto(e.target.value)} /></div>
          <button className="botao largo" disabled={!texto.trim()} onClick={() => tentar(async () => { abrir(texto); setColando(false) })}>Ler</button>
        </Folha>
      )}
    </>
  )
}

function Conferir({ atual, b }: { atual: Lote; b: Banco }) {
  const config = useConfig()
  const mudancas = escolhas.usar()
  const [aberto, setAberto] = useState('')
  const [gravando, setGravando] = useState(false)
  const destinos = (config.destinos as Destinos | undefined) ?? {}
  const c = useMemo(() => conferir(b, atual.movs, mudancas, destinos, vistosAteAgora()), [b, config, atual, mudancas])
  const marcados = c.novos.filter((i) => i.marcado)
  const mudar = (chave: string, e: Escolha) => escolhas.definir({ ...mudancas, [chave]: { ...mudancas[chave], ...e } })
  const terminar = () => { lote.definir(null); escolhas.definir({}) }
  const comValor = c.fora.filter((m) => m.valor > 0)
  const soAvisos = c.fora.filter((m) => !m.valor).map((m) => m.chave)

  const guardar = async () => {
    setGravando(true)
    await tentar(async () => {
      const r = await guardarCaptura(marcados, c.repetidos, soAvisos)
      const presas = c.repetidos.filter((i) => i.primeira && !marcados.some((m) => m.mov.chave === i.primeira)).length
      const sobra = c.novos.length - marcados.length + r.faltaram + comValor.length + presas
      avisar(r.quantos ? `${plural(r.quantos, 'lançamento guardado', 'lançamentos guardados')}.` : 'Tudo já estava aqui.', { nome: 'Desfazer', fazer: () => void tentar(r.desfazer, 'Desfeito.') })
      if (!sobra) { terminar(); ir('a/financeiro') } else scrollTo(0, 0)
    })
    setGravando(false)
  }
  const dispensar = (chaves: string[]) => tentar(() => marcarVistas(chaves.map((chave) => ({ chave }))), 'Dispensado. Não aparece mais.')
  const trocarExtrato = (cartao: boolean) => {
    escolhas.definir({})
    lote.definir({ ...atual, cartao, movs: interpretarExtrato(atual.extrato!, cartao) })
  }

  const nada = !c.novos.length && !c.repetidos.length && !comValor.length
  return (
    <>
      <Cabeca titulo={nada ? 'Tudo em dia' : 'Conferir'} texto={[c.vistos > 0 && `${plural(c.vistos, 'já tratado', 'já tratados')} antes`, nada && 'nada novo neste arquivo'].filter(Boolean).join(', ') || undefined} />
      {atual.extrato && !nada && (
        <div className="campo" role="group" aria-label="Este extrato é"><span className="rotulo">Este extrato é</span>
          <div className="fichas">{([[false, 'Da conta'], [true, 'Do cartão']] as const).map(([v, t]) => <button key={t} className="ficha" aria-pressed={atual.cartao === v} onClick={() => trocarExtrato(v)}>{t}</button>)}</div>
        </div>
      )}
      <EscolherDestinos b={b} itens={c.novos} destinos={destinos} />
      {c.novos.length > 0 && (
        <Secao titulo="Para guardar" acao={c.novos.length > 1 ? <button onClick={() => { const fora = marcados.length > 0; escolhas.definir({ ...mudancas, ...Object.fromEntries(c.novos.map((i) => [i.mov.chave, { ...mudancas[i.mov.chave], fora }])) }) }}>{marcados.length ? 'Desmarcar todos' : 'Marcar todos'}</button> : undefined}>
          <ul className="itens">
            {c.novos.map((i) => (
              <Linha key={i.mov.chave} i={i} b={b} aberta={aberto === i.mov.chave} escolha={mudancas[i.mov.chave]}
                abrir={() => setAberto(aberto === i.mov.chave ? '' : i.mov.chave)} mudar={(e) => mudar(i.mov.chave, e)} dispensar={() => dispensar([i.mov.chave])} />
            ))}
          </ul>
        </Secao>
      )}
      {c.repetidos.length > 0 && (
        <Secao titulo="Parece que já está aqui">
          <p className="aviso">Mesmo valor e data próxima. Não serão guardados de novo.</p>
          <ul className="itens">
            {c.repetidos.map((i) => (
              <li key={i.mov.chave}>
                <div className="corpo"><div className="texto"><div className="t">{i.mov.descricao || i.dados.descricao || 'Pagamento'}</div><div className="s">{dataCurta(i.mov.data)} · {i.igual}</div></div><div className="v num">{dinheiro(i.mov.valor)}</div></div>
                <button className="arquivo" onClick={() => mudar(i.mov.chave, { outra: true })}>É outra</button>
              </li>
            ))}
          </ul>
        </Secao>
      )}
      {comValor.length > 0 && (
        <Secao titulo="Não viraram lançamento" acao={<button onClick={() => dispensar(comValor.map((m) => m.chave))}>Dispensar todos</button>}>
          <ul className="itens">
            {comValor.map((m) => (
              <li key={m.chave}>
                <div className="corpo"><div className="texto"><div className="t">{m.texto}</div><div className="s" style={{ whiteSpace: 'normal' }}>{dataCurta(m.data)} · {m.motivo}</div></div><div className="v num">{dinheiro(m.valor)}</div></div>
                <button className="arquivo" onClick={() => { mudar(m.chave, { tipo: 'despesas' }); setAberto(m.chave) }}>Registrar</button>
              </li>
            ))}
          </ul>
        </Secao>
      )}
      {!!atual.extrato?.ilegiveis.length && (
        <Secao titulo="Linhas que não consegui ler">
          <p className="aviso">Confira no banco e registre à mão, se for o caso.</p>
          {atual.extrato.ilegiveis.map((l, n) => <p key={n} className="original" style={{ margin: '10px 0 0' }}>{l}</p>)}
        </Secao>
      )}
      {soAvisos.length > 0 && <p className="aviso">{plural(soAvisos.length, 'aviso sem valor em reais foi ignorado', 'avisos sem valor em reais foram ignorados')}.</p>}
      {marcados.length > 0
        ? <button className="botao largo guardar num" disabled={gravando} onClick={guardar}>Guardar {plural(marcados.length, 'lançamento', 'lançamentos')}</button>
        : c.repetidos.length > 0 && !c.novos.length && <button className="botao largo" style={{ marginTop: 24 }} disabled={gravando} onClick={guardar}>Certo, já estavam aqui</button>}
      <button className="arquivo" style={{ marginTop: 12 }} onClick={terminar}>{nada ? 'Escolher outro arquivo' : 'Sair sem guardar o resto'}</button>
    </>
  )
}

/** Uma vez por banco: de qual conta e cartão saem os lançamentos dele. */
function EscolherDestinos({ b, itens, destinos }: { b: Banco; itens: Item[]; destinos: Destinos }) {
  const origens = [...new Set(itens.map((i) => i.mov.origem))]
  return origens.map((o) => {
    const tipos = new Set(itens.filter((i) => i.mov.origem === o && !i.baixa).map((i) => i.tipo))
    const usa = { contas: tipos.has('despesas') || tipos.has('entradas') || tipos.has('pagamentos'), cartoes: tipos.has('compras') || tipos.has('pagamentos') }
    const destino = destinoDe(o, destinos, b)
    const campo = (col: 'contas' | 'cartoes', chave: 'conta' | 'cartao', rotulo: string) => {
      const gravar = (id?: string) => tentar(() => configurar('destinos', { ...destinos, [o]: { ...destinos[o], [chave]: id } }))
      return (
        <div className="campo">
          <label htmlFor={`${chave}-${o}`}>{rotulo}</label>
          <select id={`${chave}-${o}`} value={destino[chave] ?? ''} onChange={(e) => (e.target.value === '+' ? abrirFormulario({ colecao: col, aoSalvar: (r) => void gravar(r.id) }) : void gravar(e.target.value || undefined))}>
            <option value="">Escolher…</option>
            {listar(b, col).filter((r) => r.id === destino[chave] || (!r.dados.arquivada && !r.dados.arquivado)).map((r) => <option key={r.id} value={r.id}>{r.dados.nome}</option>)}
            <option value="+">{col === 'contas' ? 'Cadastrar conta…' : 'Cadastrar cartão…'}</option>
          </select>
        </div>
      )
    }
    if (!usa.contas && !usa.cartoes) return null
    return (
      <div key={o} className="painel-fundo" style={{ padding: '14px 16px 8px' }}>
        <p style={{ marginBottom: 8 }}>{o}</p>
        <div className="destinos">{usa.contas && campo('contas', 'conta', 'Conta')}{usa.cartoes && campo('cartoes', 'cartao', 'Cartão')}</div>
      </div>
    )
  })
}

const quando = (m: Movimento) => {
  if (m.dataIncerta) return 'hoje (sem data no aviso)'
  return Math.abs(diasEntre(m.data, hoje())) <= 1 ? relativo(m.data) : dataCurta(m.data)
}

interface PropsLinha { i: Item; b: Banco; aberta: boolean; escolha?: Escolha; abrir: () => void; mudar: (e: Escolha) => void; dispensar: () => void }
function Linha({ i, b, aberta, escolha, abrir: alternar, mudar, dispensar }: PropsLinha) {
  const { mov: m, dados: d } = i
  const titulo = i.tipo === 'pagamentos' ? 'Pagamento de fatura' : d.descricao
  const id = (c: string) => `${c}-${m.chave}`
  const resumo = [i.baixa ? 'quita a conta a pagar' : d.categoria, quando(m), d.parcelas > 1 && `${d.parcelas}x`].filter(Boolean).join(' · ')
  const usadas = [...listar(b, 'despesas'), ...listar(b, 'compras')].map((r) => r.dados.categoria as string)
  const deEntrada = [...listar(b, 'entradas')].map((r) => r.dados.categoria as string)
  const base = i.tipo === 'entradas' ? ['Salário', 'Estágio', 'Freelance', 'Presente', 'Reembolso', 'Rendimento', ...deEntrada] : [...CATEGORIAS_DESPESA, ...usadas, SEM_CATEGORIA]
  const categorias = [...new Set([...base, d.categoria].filter(Boolean))]
  const completo = () => abrirFormulario({ colecao: i.tipo, copiaDe: m.chave, iniciais: d })
  return (
    <>
      <li className={`trazido${i.marcado ? '' : ' desligado'}`}>
        <button className="marcar" aria-pressed={i.marcado} disabled={!!i.erro} aria-label={`Guardar ${titulo}`} onClick={() => mudar({ fora: i.marcado })} />
        <button className="corpo" aria-expanded={aberta} onClick={alternar}>
          <span className="texto"><span className="t">{titulo}</span><span className="s" style={{ display: 'block' }}>{i.erro ? <span className="falta">{i.erro}</span> : resumo}</span></span>
          <span className="v num">{i.tipo === 'entradas' ? '+ ' : ''}{dinheiro(m.valor)}</span>
        </button>
      </li>
      {aberta && (
        <li className="detalhe">
          <p className="original">{m.texto}</p>
          {!i.baixa && (
            <>
              <div className="campo" role="group" aria-label="O que é"><span className="rotulo">O que é</span><div className="fichas">{TIPOS.map(([t, n]) => <button key={t} className="ficha" aria-pressed={i.tipo === t} onClick={() => mudar({ tipo: t, categoria: undefined })}>{n}</button>)}</div></div>
              {i.tipo !== 'pagamentos' && (
                <>
                  <div className="campo"><label htmlFor={id('n')}>Nome</label><input id={id('n')} value={escolha?.descricao ?? d.descricao ?? ''} onChange={(e) => mudar({ descricao: e.target.value })} /></div>
                  <div className="campo"><label htmlFor={id('c')}>Categoria</label><select id={id('c')} value={d.categoria ?? ''} onChange={(e) => mudar({ categoria: e.target.value || undefined })}>{i.tipo === 'entradas' && <option value="">Escolher…</option>}{categorias.map((x) => <option key={x}>{x}</option>)}</select></div>
                  <p className="aviso" style={{ marginTop: -6 }}>Da próxima vez, esta loja já vem com o nome e a categoria que você deixar.</p>
                </>
              )}
            </>
          )}
          <div className="linha-botoes">
            {!i.baixa && <button className="botao leve-b" onClick={completo}>Abrir ficha completa</button>}
            <button className="botao leve-b" onClick={dispensar}>Dispensar</button>
          </div>
        </li>
      )}
    </>
  )
}

export function TelaGuiaAtalhos() {
  const copiar = () => tentar(() => navigator.clipboard.writeText(`${MARCA} `), 'Marca copiada.')
  return (
    <>
      <Cabeca titulo="Ligar a captura" texto="Uma vez só, no app Atalhos. Antes, veja a versão em Ajustes › Geral › Sobre: ler os avisos do banco só existe do iOS 27 em diante." />
      <Secao titulo="iOS 27 ou mais novo">
        <ol className="passos">
          <li>No app do banco, deixe ligados os avisos de <b>todas</b> as compras e de Pix, com o valor aparecendo.</li>
          <li>Abra o <b>Atalhos</b> e toque em <b>+</b>. Se aparecer a tela de descrever o atalho, toque em <b>Editar</b>.</li>
          <li>Acima da lista de ações, toque em <b>Automação</b> e escolha <b>Notificação</b>. Depois escolha o app do banco.</li>
          <li>Na seta ao lado da notificação, desligue <b>confirmar antes de executar</b>. Em <b>ⓘ › Privacidade</b>, permita executar com o iPhone bloqueado.</li>
          <li>
            Adicione a ação <b>Texto</b> e monte assim, tocando nas variáveis para incluir cada uma:
            <p className="receita">{MARCA} <b>Data atual</b> | <b>App</b> | <b>Título</b> | <b>Corpo</b></p>
            <button className="arquivo" onClick={copiar}>Copiar a marca {MARCA}</button>
          </li>
          <li>Adicione a ação <b>Adicionar ao arquivo de texto</b>, com o nome <b>gastos.txt</b> e a opção de criar nova linha ligada.</li>
          <li>Na próxima compra, deixe o <b>iPhone bloqueado</b> quando o aviso chegar. Depois volte aqui e escolha o arquivo: a compra precisa aparecer na lista.</li>
        </ol>
      </Secao>
      <Secao titulo="iOS 17 a 26">
        <p className="aviso">Pega só o que você pagar por aproximação com o iPhone. Pix, boleto e o resto entram pelo extrato do banco.</p>
        <ol className="passos">
          <li>No <b>Atalhos</b>, abra a aba <b>Automação</b>, toque em <b>+</b> e escolha <b>Transação</b>. Marque seus cartões e <b>executar imediatamente</b>.</li>
          <li>
            Adicione a ação <b>Texto</b>. Escreva a palavra Carteira e a frase como estão, e inclua as variáveis:
            <p className="receita">{MARCA} <b>Data atual</b> | Carteira | <b>Comerciante</b> | Compra aprovada de <b>Valor</b></p>
          </li>
          <li>Adicione a ação <b>Adicionar ao arquivo de texto</b>, como no passo 6 acima.</li>
        </ol>
      </Secao>
      <p className="aviso">Use um caminho só, para a mesma compra não chegar duas vezes. Os nomes dos botões podem mudar um pouco conforme a versão. O arquivo guarda os textos sem senha; você pode apagá-lo de vez em quando, depois de trazer os gastos.</p>
      <div className="linha-botoes"><a className="botao" href="#/trazer">Trazer gastos</a></div>
    </>
  )
}
