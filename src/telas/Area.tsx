import { useBanco } from '../dados/loja'
import { listar, type Banco } from '../dados/tipos'
import { colecao, obterArea } from '../modelo'
import { anoDe, hoje, intervalo, mesDe, mesesDoAno, somarDias } from '../regras/datas'
import { duracao, mesCurto, nomeDoMes, numero, plural, porcento, dataCurta } from '../regras/formato'
import { medir } from '../regras/metas'
import { aguaNoDia, mediaRecente, metasDoAno, minutosDeSono, nutricaoNoDia, NUTRIENTES, progressoTreinos, sequencia } from '../regras/saude'
import { Cabeca, Numeros, Progresso, Secao } from '../ui/base'
import { Barras, Colunas } from '../ui/graficos'
import { ResumoFinanceiroTela } from './Financeiro'
import { ResumoOabTela } from './Oab'

const contar = (b: Banco, id: string) => listar(b, id).length
const porChave = (valores: (string | undefined)[]) => {
  const m = new Map<string, number>()
  for (const v of valores) if (v) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].map(([nome, valor]) => ({ nome, valor, texto: numero(valor) })).sort((x, y) => y.valor - x.valor)
}
const porMes = (ano: number, valor: (mes: string) => number) =>
  mesesDoAno(ano).map((m) => ({ rotulo: mesCurto(m).charAt(0).toUpperCase(), nome: nomeDoMes(m), valores: [valor(m)] }))

export function TelaArea({ id }: { id: string }) {
  const banco = useBanco()
  const a = obterArea(id)
  if (!a) return <Cabeca titulo="Área não encontrada" />
  return (
    <>
      <Cabeca titulo={a.nome} numeral={`Capítulo ${a.numeral}`} />
      {id === 'saude' ? <Saude b={banco} />
        : id === 'cultura' ? <Cultura b={banco} />
        : id === 'financeiro' ? <ResumoFinanceiroTela b={banco} />
        : id === 'oab' ? <ResumoOabTela b={banco} />
        : id === 'academico' ? <Academico b={banco} />
        : id === 'espiritualidade' ? <Espiritualidade b={banco} />
        : null}
      <Secao titulo={id === 'oab' || id === 'financeiro' ? 'Tudo desta área' : 'Conteúdo'}>
        <ol className="indice simples">
          {a.colecoes.map((c) => (
            <li key={c}><a href={`#/c/${c}`}><span className="nome">{colecao(c).plural}</span><span className="pontos" /><span className="marca num">{contar(banco, c) || ''}</span></a></li>
          ))}
          {id === 'vida' && <li><a href={`#/retrospectiva/${anoDe(hoje())}`}><span className="nome">Retrospectiva do ano</span><span className="pontos" /><span className="marca">{anoDe(hoje())}</span></a></li>}
          {id === 'organizacao' && <li><a href="#/agenda"><span className="nome">Agenda integrada</span><span className="pontos" /></a></li>}
        </ol>
      </Secao>
    </>
  )
}

function Academico({ b }: { b: Banco }) {
  const mes = { de: `${mesDe(hoje())}-01`, ate: hoje() }
  const pendentes = listar(b, 'avaliacoes').filter((a) => !a.dados.feita && a.dados.data >= hoje()).length
  return <Numeros lista={[['Estudo neste mês', duracao(medir(b, 'Horas de estudo', mes) * 60)], ['Provas e entregas à frente', numero(pendentes)]]} />
}

function Espiritualidade({ b }: { b: Banco }) {
  const dias = new Set(listar(b, 'diario').map((d) => d.dados.data))
  const marcados = intervalo(somarDias(hoje(), -34), hoje())
  if (!dias.size) return null
  return (
    <>
      <Numeros lista={[['Sequência', plural(sequencia(dias), 'dia', 'dias')], ['Dias neste ano', numero([...dias].filter((d) => anoDe(d) === anoDe(hoje())).length)]]} />
      <div className="calendario calor" style={{ marginTop: 16 }} aria-label="Últimas 5 semanas">{marcados.map((d) => <i key={d} className={dias.has(d) ? 'sim' : ''}>{Number(d.slice(8))}</i>)}</div>
    </>
  )
}

const NOMES = { kcal: 'Calorias', proteinas: 'Proteínas', carboidratos: 'Carboidratos', gorduras: 'Gorduras', fibras: 'Fibras' } as const

function Saude({ b }: { b: Banco }) {
  const dia = hoje()
  const ano = anoDe(dia)
  const metas = metasDoAno(b, ano)
  const t = progressoTreinos(b)
  const comida = nutricaoNoDia(b, dia)
  const sono = mediaRecente(listar(b, 'sono'), (r) => minutosDeSono(r.dados as { dormiu: string; acordou: string }), 7)
  const tela = mediaRecente(listar(b, 'tela'), (r) => r.dados.minutos, 7)
  const agua = aguaNoDia(b, dia)
  const treinosDoAno = listar(b, 'treinos').filter((x) => anoDe(x.dados.data) === ano)
  const semana = intervalo(somarDias(dia, -13), dia)
  const diaria = (nome: string, valor: (d: string) => number) => semana.map((d) => ({ rotulo: d.slice(8), nome: `${nome} em ${dataCurta(d)}`, valores: [valor(d)] }))
  const doDia = (c: string, d: string) => listar(b, c).find((r) => r.dados.data === d)?.dados
  return (
    <>
      <p className="destaque num">{numero(t.feitos)}<span className="leve" style={{ letterSpacing: 0 }}> de {numero(t.meta)} treinos em {ano}</span></p>
      <Progresso nome={t.faltam ? `Faltam ${numero(t.faltam)}` : 'Meta cumprida'} valor={porcento(t.feitos / t.meta)} fracao={t.feitos / t.meta} />
      <p className="aviso">
        {t.faltam > 0 && (t.semanaNecessaria > 14 ? 'A meta já não cabe nos dias que restam deste ano. ' : `Para chegar lá: ${numero(Math.round(t.semanaNecessaria * 10) / 10)} por semana. `)}
        {t.projecao === null ? 'A projeção aparece depois de quatro semanas de ano.' : `No ritmo atual, o ano fecha com ${numero(t.projecao)}.`}
      </p>
      <Numeros lista={[
        ['Água hoje', `${numero(agua)} ml`, agua < metas.agua ? `faltam ${numero(metas.agua - agua)} ml` : 'meta cumprida'],
        ['Sono, média de 7 dias', sono ? duracao(sono.media) : 'Sem registros', sono ? `${plural(sono.dias, 'noite', 'noites')} · meta ${metas.sono}h` : undefined],
        ['Tela, média de 7 dias', tela ? duracao(tela.media) : 'Sem registros', tela ? `${plural(tela.dias, 'dia', 'dias')}${metas.tela ? ` · máximo ${duracao(metas.tela)}` : ''}` : undefined],
        ['Calorias hoje', numero(comida.kcal), metas.kcal ? `de ${numero(metas.kcal)}` : 'sem meta definida'],
      ]} />
      <Colunas titulo={`Treinos por mês em ${ano}`} dados={porMes(ano, (m) => treinosDoAno.filter((x) => mesDe(x.dados.data) === m).length)} formato={numero} />
      {treinosDoAno.length > 0 && <Barras dados={porChave(treinosDoAno.map((x) => x.dados.modalidade))} />}
      <Secao titulo="Nutrição de hoje" acao={<a href="#/c/metasSaude">Metas</a>}>
        {NUTRIENTES.map((n) => {
          const meta = metas[n]
          const un = n === 'kcal' ? 'kcal' : 'g'
          return meta
            ? <Progresso key={n} nome={NOMES[n]} valor={`${numero(comida[n])} de ${numero(meta)} ${un}`} fracao={comida[n] / meta} />
            : <div key={n} className="progresso"><div className="topo"><span>{NOMES[n]}</span><span className="leve num">{numero(comida[n])} {un}</span></div></div>
        })}
      </Secao>
      <Secao titulo="Últimas duas semanas">
        <Colunas titulo="Água por dia" dados={diaria('Água', (d) => aguaNoDia(b, d))} formato={(n) => `${numero(n)} ml`} />
        <Colunas titulo="Sono por noite" dados={diaria('Sono', (d) => { const s = doDia('sono', d); return s ? minutosDeSono(s as { dormiu: string; acordou: string }) : 0 })} formato={duracao} />
        <Colunas titulo="Tela por dia" dados={diaria('Tela', (d) => doDia('tela', d)?.minutos ?? 0)} formato={duracao} />
      </Secao>
    </>
  )
}

function Cultura({ b }: { b: Banco }) {
  const ano = anoDe(hoje())
  const p = (a: number) => ({ de: `${a}-01-01`, ate: `${a}-12-31` })
  const lidos = listar(b, 'livros').filter((l) => l.dados.status === 'Lido' && l.dados.termino && anoDe(l.dados.termino) === ano)
  const filmes = listar(b, 'filmes').filter((f) => f.dados.data && anoDe(f.dados.data) === ano)
  const media = (rs: typeof lidos) => {
    const n = rs.filter((r) => r.dados.nota)
    return n.length ? numero(Math.round((n.reduce((s, r) => s + r.dados.nota, 0) / n.length) * 10) / 10) : 'Sem notas'
  }
  const antes = (fonte: string) => `${numero(medir(b, fonte, p(ano - 1)))} em ${ano - 1}`
  return (
    <>
      <Numeros lista={[
        ['Livros no ano', numero(lidos.length), antes('Livros lidos')], ['Páginas lidas', numero(medir(b, 'Páginas lidas', p(ano))), antes('Páginas lidas')],
        ['Filmes no ano', numero(filmes.length), antes('Filmes assistidos')], ['Nota média', media(lidos), `filmes: ${media(filmes)}`],
      ]} />
      <Colunas titulo={`Livros e filmes por mês em ${ano}`} series={['Livros', 'Filmes']} formato={numero}
        dados={mesesDoAno(ano).map((m) => ({ rotulo: mesCurto(m).charAt(0).toUpperCase(), nome: nomeDoMes(m), valores: [lidos.filter((l) => mesDe(l.dados.termino) === m).length, filmes.filter((f) => mesDe(f.dados.data) === m).length] }))} />
      {lidos.some((l) => l.dados.genero) && <Secao titulo="Gêneros lidos"><Barras dados={porChave(lidos.map((l) => l.dados.genero))} /></Secao>}
      {filmes.some((f) => f.dados.local || f.dados.genero) && <Secao titulo="Filmes do ano"><Barras dados={[...porChave(filmes.map((f) => f.dados.local)), ...porChave(filmes.map((f) => f.dados.genero))]} maximo={filmes.length} /></Secao>}
    </>
  )
}
