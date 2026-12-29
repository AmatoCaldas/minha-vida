import { useEffect, useState } from 'react'
import { gerarBackup, importarBackup } from '../dados/backup'
import { configurar, esvaziarLixeira, listarLixeira, restaurar, useBanco, useConfig } from '../dados/loja'
import { achar, listar, type Banco, type Registro } from '../dados/tipos'
import { areas, colecao, colecoes, type Campo } from '../modelo'
import { ORIGENS } from '../regras/agenda'
import { hoje } from '../regras/datas'
import { numero, plural } from '../regras/formato'
import { entregar } from '../ui/arquivo'
import { avisar, Cabeca, confirmar, Secao, tentar } from '../ui/base'
import { CARTOES, cartoesDoPainel } from './Painel'

export interface Lembrete { ativo: boolean; dias: number }
const DIAS_PADRAO: Readonly<Record<string, number>> = { avaliacoes: 7, edicoes: 30, viagens: 7, datas: 7, cartoes: 5, despesas: 3, tccEtapas: 7, projetos: 7, metas: 7, planosLeitura: 7 }

/** Quais origens lembram e com quantos dias de antecedência. */
export function lembretesAtivos(config: Readonly<Record<string, unknown>>): Record<string, Lembrete> {
  const salvos = (config.lembretes as Record<string, Lembrete> | undefined) ?? {}
  return Object.fromEntries(Object.keys(ORIGENS).map((o) => [o, salvos[o] ?? { ativo: o !== 'treinos', dias: DIAS_PADRAO[o] ?? 1 }]))
}

/** Planilha: ponto e vírgula e BOM para o Excel e o Numbers em português abrirem certo. */
export function gerarCsv(b: Banco, id: string): string {
  const c = colecao(id)
  const campos = c.campos.filter((f) => !['imagem', 'arquivos'].includes(f.tipo))
  const texto = (f: Campo, v: unknown): string => {
    if (v === undefined || v === null) return ''
    if (f.tipo === 'dinheiro') return ((v as number) / 100).toFixed(2).replace('.', ',')
    if (f.tipo === 'numero') return String(v).replace('.', ',')
    if (f.tipo === 'sim') return v ? 'Sim' : 'Não'
    if (f.tipo === 'ref' || f.tipo === 'refs') return [v].flat().map((x) => { const a = achar(b, f.ref!, x); return a ? colecao(f.ref!).titulo(a.dados, b) : '' }).join(', ')
    if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? (x as { texto?: string }).texto ?? Object.values(x as object).join(' ') : x)).join(' | ')
    return String(v)
  }
  const celula = (t: string) => {
    // Texto que começa como fórmula é neutralizado: a planilha não pode executá-lo.
    const seguro = /^[=+@\t]|^-(?![\d,]+$)/.test(t) ? `'${t}` : t
    return /[";\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro
  }
  const linhas = [campos.map((f) => f.rotulo), ...listar(b, id).map((r) => campos.map((f) => texto(f, r.dados[f.id])))]
  return '\ufeff' + linhas.map((l) => l.map(celula).join(';')).join('\r\n')
}

export function TelaAjustes() {
  const banco = useBanco()
  const config = useConfig()
  const [pronto, setPronto] = useState<Blob | null>(null)
  const [planilha, setPlanilha] = useState('')
  const [espaco, setEspaco] = useState('')
  const [protegido, setProtegido] = useState<boolean | null>(null)
  const [nome, setNome] = useState((config.nome as string) ?? '')
  const painel = cartoesDoPainel(config)
  const ocultas = (config.areasOcultas as string[] | undefined) ?? []
  const lembretes = lembretesAtivos(config)
  const total = Object.values(banco).reduce((s, l) => s + l.length, 0)
  const ultimo = config.ultimoBackup as number | undefined

  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtegido, () => undefined)
    navigator.storage?.estimate?.().then((e) => setEspaco(`${numero(Math.round(((e.usage ?? 0) / 1048576) * 10) / 10)} MB`), () => undefined)
  }, [])
  // Dados mudaram depois de preparar: o arquivo pronto ficou velho.
  useEffect(() => setPronto(null), [banco])

  const mover = (i: number, n: number) => {
    const nova = [...painel]
    const [x] = nova.splice(i, 1)
    nova.splice(i + n, 0, x)
    return tentar(() => configurar('painel', nova))
  }
  const importar = async (f?: File) => {
    if (!f) return
    await tentar(async () => {
      const r = await importarBackup(await f.text())
      avisar(`${plural(r.novos, 'novo', 'novos')}, ${plural(r.atualizados, 'atualizado', 'atualizados')}, ${numero(r.mantidos)} já em dia.${r.ignorados ? ` ${numero(r.ignorados)} não reconhecidos.` : ''}`)
    })
  }
  return (
    <>
      <Cabeca titulo="Ajustes" />
      <Secao titulo="Backup">
        <p style={{ marginTop: 14 }}>Seus {numero(total)} registros existem só neste aparelho. Apagar o app da Tela de Início apaga tudo: guarde uma cópia no iCloud Drive toda semana.</p>
        <p className="aviso">{ultimo ? `Último backup: ${new Date(ultimo).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}.` : 'Nenhum backup feito ainda.'} O arquivo não tem senha: guarde em lugar seu.</p>
        <div className="linha-botoes">
          {/* Em dois toques porque o iPhone só abre o compartilhamento logo após um toque. */}
          {!pronto
            ? <button className="botao" onClick={() => tentar(async () => setPronto(await gerarBackup()))}>Preparar backup</button>
            : <button className="botao" onClick={() => tentar(async () => { await entregar(pronto, `minha-vida-${hoje()}.json`); setPronto(null); await configurar('ultimoBackup', Date.now()) }, 'Backup entregue.')}>Salvar backup ({numero(Math.ceil(pronto.size / 1024))} KB)</button>}
          <label className="botao leve-b">Restaurar backup<input type="file" accept=".json,application/json" className="oculto" onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = '' }} /></label>
        </div>
        <p className="aviso">Restaurar junta os dados: o mais recente vence e nada daqui é apagado. Serve também para passar de um aparelho a outro.</p>
      </Secao>
      <Secao titulo="Você e a aparência">
        <div className="campo" style={{ marginTop: 14 }}><label htmlFor="nome">Como quer ser chamada ou chamado</label><input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => tentar(() => configurar('nome', nome.trim()))} /></div>
        <div className="fichas">{[['sistema', 'Igual ao iPhone'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, t]) => <button key={v} className="ficha" aria-pressed={(config.tema ?? 'sistema') === v} onClick={() => tentar(() => configurar('tema', v))}>{t}</button>)}</div>
      </Secao>
      <Secao titulo="Painel inicial">
        <ul className="itens">
          {painel.map((c, i) => (
            <li key={c.id}>
              <span className="corpo"><span className="texto">{CARTOES[c.id]}</span></span>
              <button className="arquivo" disabled={!i} style={{ opacity: i ? 1 : 0.3 }} onClick={() => mover(i, -1)} aria-label={`Subir ${CARTOES[c.id]}`}>Subir</button>
              <button className="chavinha" role="switch" aria-checked={c.visivel} aria-label={CARTOES[c.id]} onClick={() => tentar(() => configurar('painel', painel.map((x) => (x.id === c.id ? { ...x, visivel: !x.visivel } : x))))} />
            </li>
          ))}
        </ul>
        <p className="aviso" style={{ marginBottom: 10 }}>Áreas que mostram número no índice:</p>
        <div className="fichas">{areas.map((a) => <button key={a.id} className="ficha" aria-pressed={!ocultas.includes(a.id)} onClick={() => tentar(() => configurar('areasOcultas', ocultas.includes(a.id) ? ocultas.filter((x) => x !== a.id) : [...ocultas, a.id]))}>{a.nome}</button>)}</div>
      </Secao>
      <Secao titulo="Lembretes">
        <p className="aviso">Aparecem no painel e viram alerta quando você manda a agenda para o Calendário do iPhone.</p>
        <ul className="itens">
          {Object.entries(ORIGENS).filter(([o]) => o !== 'treinos').map(([o, rotulo]) => {
            const l = lembretes[o]
            const mudar = (m: Partial<Lembrete>) => tentar(() => configurar('lembretes', { ...lembretes, [o]: { ...l, ...m } }))
            return (
              <li key={o}>
                <span className="corpo"><span className="texto">{rotulo}</span></span>
                {l.ativo && <select aria-label={`Antecedência de ${rotulo}`} value={l.dias} onChange={(e) => mudar({ dias: Number(e.target.value) })} style={{ background: 'none', border: 0, color: 'var(--vinho)', fontSize: 16, minHeight: 44 }}>{[0, 1, 2, 3, 5, 7, 15, 30].map((d) => <option key={d} value={d}>{d ? plural(d, 'dia antes', 'dias antes') : 'no dia'}</option>)}</select>}
                <button className="chavinha" role="switch" aria-checked={l.ativo} aria-label={rotulo} onClick={() => mudar({ ativo: !l.ativo })} />
              </li>
            )
          })}
        </ul>
      </Secao>
      <Secao titulo="Exportar planilha">
        <div className="campo" style={{ marginTop: 14 }}><label htmlFor="planilha">O que exportar</label><select id="planilha" value={planilha} onChange={(e) => setPlanilha(e.target.value)}><option value="">Escolher…</option>{colecoes.filter((c) => listar(banco, c.id).length).map((c) => <option key={c.id} value={c.id}>{c.plural}</option>)}</select></div>
        <button className="botao leve-b" disabled={!planilha} onClick={() => tentar(() => entregar(new Blob([gerarCsv(banco, planilha)], { type: 'text/csv' }), `${planilha}-${hoje()}.csv`))}>Exportar CSV</button>
      </Secao>
      <Secao titulo="Dados neste aparelho">
        <p className="aviso">{espaco && `${espaco} em uso. `}{protegido === true ? 'O sistema marcou estes dados como permanentes.' : protegido === false ? 'O sistema ainda não garantiu a permanência destes dados. Instalar na Tela de Início e manter o backup resolve.' : ''}</p>
        <a className="arquivo" href="#/lixeira">Abrir a lixeira</a>
      </Secao>
    </>
  )
}

export function TelaLixeira() {
  const banco = useBanco()
  const [itens, setItens] = useState<Registro[]>([])
  const reler = () => void listarLixeira().then(setItens, console.error)
  useEffect(reler, [banco])
  return (
    <>
      <Cabeca titulo="Lixeira" texto="O que foi excluído fica aqui até você esvaziar." />
      {!itens.length ? <p className="vazio">A lixeira está vazia.</p> : (
        <>
          <ul className="itens">{itens.map((r) => (
            <li key={r.id}><div className="corpo"><div className="texto"><div className="t">{colecao(r.colecao).titulo(r.dados, banco)}</div><div className="s">{colecao(r.colecao).nome} · {new Date(r.excluidoEm!).toLocaleDateString('pt-BR')}</div></div></div><button className="arquivo" onClick={() => tentar(() => restaurar(r), 'Restaurado.')}>Restaurar</button></li>
          ))}</ul>
          <div className="linha-botoes"><button className="botao leve-b" onClick={async () => { if (await confirmar('Apagar de vez?', `${plural(itens.length, 'registro será apagado', 'registros serão apagados')} com o histórico. Não dá para desfazer.`, 'Apagar de vez') && (await tentar(esvaziarLixeira, 'Lixeira esvaziada.'))) reler() }}>Esvaziar lixeira</button></div>
        </>
      )}
    </>
  )
}
