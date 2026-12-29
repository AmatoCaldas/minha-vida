import { useMemo, useState } from 'react'
import { useBanco } from '../dados/loja'
import { achar, listar, type Banco } from '../dados/tipos'
import { anoDe, diaNoMes, hoje, mesDe, mesesDoAno, somarMeses } from '../regras/datas'
import { fatura, faturas, gastos, resumo, saldoConta, saldoReserva, saldoTotal, totalReservado } from '../regras/financeiro'
import { dataCurta, dinheiro, mesCurto, nomeDoMes, porcento, relativo } from '../regras/formato'
import { Cabeca, Icone, Numeros, Progresso, Secao, Vazio } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { Barras, Colunas } from '../ui/graficos'

const somar = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0)
const barras = (c: { nome: string; valor: number }[]) => c.map((x) => ({ ...x, texto: `${dinheiro(x.valor)} · ${porcento(x.valor / somar(c))}` }))

export function ResumoFinanceiroTela({ b }: { b: Banco }) {
  const [modo, setModo] = useState<'Mês' | 'Ano'>('Mês')
  const [mes, setMes] = useState(mesDe(hoje()))
  const contas = listar(b, 'contas').filter((c) => !c.dados.arquivada)
  if (!contas.length) {
    return <Vazio texto="Para começar, cadastre uma conta com o saldo de hoje. Pode ser até a carteira."><button className="botao" onClick={() => abrirFormulario({ colecao: 'contas' })}>Cadastrar conta</button></Vazio>
  }
  const ano = anoDe(`${mes}-01`)
  const andar = (n: number) => setMes(somarMeses(mes, modo === 'Mês' ? n : n * 12))
  return (
    <>
      <p className="leve">Saldo disponível hoje</p>
      <p className="destaque num">{dinheiro(saldoTotal(b))}</p>
      <p className="aviso num">Mais {dinheiro(totalReservado(b))} guardados em reservas.</p>
      <a className="botao largo" href="#/trazer" style={{ marginTop: 18 }}>Trazer gastos do banco</a>
      <div className="trio">
        <button className="botao leve-b" onClick={() => abrirFormulario({ colecao: 'despesas' })}>Despesa</button>
        <button className="botao leve-b" onClick={() => abrirFormulario({ colecao: 'compras' })}>No cartão</button>
        <button className="botao leve-b" onClick={() => abrirFormulario({ colecao: 'entradas' })}>Entrada</button>
      </div>
      <div className="fichas" style={{ marginTop: 28 }}>{(['Mês', 'Ano'] as const).map((m) => <button key={m} className="ficha" aria-pressed={modo === m} onClick={() => setModo(m)}>{m}</button>)}</div>
      <div className="mes-nav" style={{ marginTop: 6 }}>
        <button aria-label="Anterior" onClick={() => andar(-1)}><Icone nome="esquerda" /></button>
        <h2>{modo === 'Mês' ? nomeDoMes(mes) : ano}</h2>
        <button aria-label="Próximo" onClick={() => andar(1)}><Icone nome="direita" /></button>
      </div>
      {modo === 'Mês' ? <Mensal b={b} mes={mes} /> : <Anual b={b} ano={ano} />}
      <Secao titulo="Contas" acao={<a href="#/c/contas">Gerenciar</a>}>
        <ul className="itens">{contas.map((c) => <li key={c.id}><a className="corpo" href={`#/r/${c.id}`}><span className="texto">{c.dados.nome}</span><span className="v num">{dinheiro(saldoConta(b, c))}</span></a></li>)}</ul>
      </Secao>
      {listar(b, 'reservas').some((r) => !r.dados.arquivada) && (
        <Secao titulo="Reservas" acao={<button onClick={() => abrirFormulario({ colecao: 'movimentos' })}>Guardar</button>}>
          {listar(b, 'reservas').filter((r) => !r.dados.arquivada).map((r) => { const s = saldoReserva(b, r); return <Progresso key={r.id} href={`#/r/${r.id}`} nome={r.dados.nome} valor={r.dados.meta ? `${dinheiro(s)} de ${dinheiro(r.dados.meta)}` : dinheiro(s)} fracao={r.dados.meta ? s / r.dados.meta : 0} /> })}
        </Secao>
      )}
    </>
  )
}

function Mensal({ b, mes }: { b: Banco; mes: string }) {
  const r = useMemo(() => resumo(b, [mes]), [b, mes])
  const doMes = useMemo(() => faturas(b).filter((f) => f.mes === mes), [b, mes])
  const aVencer = listar(b, 'despesas').filter((d) => !d.dados.paga && mesDe(d.dados.data) === mes).sort((x, y) => x.dados.data.localeCompare(y.dados.data))
  const pendente = doMes.reduce((s, f) => s + f.pendente, 0)
  return (
    <>
      <Numeros lista={[
        ['Entrou', dinheiro(r.entradas)], ['Gastou', dinheiro(r.gastos), r.gastosCartao ? `${dinheiro(r.gastosCartao)} no cartão` : undefined],
        ['Entrou menos gastou', dinheiro(r.entradas - r.gastos)], ['Guardou', dinheiro(r.guardado)],
        ['Faturas pagas', dinheiro(r.faturasPagas), 'não contam como gasto novo'], ['Ainda a pagar', dinheiro(r.aPagar + pendente), 'contas e faturas'],
      ]} />
      <p className="aviso">Cada compra conta uma vez, no mês em que foi feita. Parceladas entram uma parcela por mês.</p>
      {r.porCategoria.length > 0 && <Secao titulo="Para onde foi"><Barras dados={barras(r.porCategoria)} /></Secao>}
      {doMes.length > 0 && (
        <Secao titulo="Faturas do mês">
          <ul className="itens">{doMes.map((f) => <li key={f.cartao.id}><a className="corpo" href={`#/fatura/${f.cartao.id}/${f.mes}`}><span className="texto"><span className="t">{f.cartao.dados.nome}</span><span className="s">{f.situacao} · vence {dataCurta(f.venceEm)}</span></span><span className="v num">{dinheiro(f.total)}</span></a></li>)}</ul>
        </Secao>
      )}
      {aVencer.length > 0 && (
        <Secao titulo="Contas a pagar">
          <ul className="itens">{aVencer.map((d) => <li key={d.id}><a className="corpo" href={`#/r/${d.id}`}><span className="texto"><span className="t">{d.dados.descricao}</span><span className="s">vence {relativo(d.dados.data)}</span></span><span className="v num">{dinheiro(d.dados.valor)}</span></a></li>)}</ul>
        </Secao>
      )}
    </>
  )
}

function Anual({ b, ano }: { b: Banco; ano: number }) {
  const { total, meses, comGasto } = useMemo(() => {
    const todos = gastos(b)
    const porMes = mesesDoAno(ano).map((m) => ({ m, r: resumo(b, [m], todos) }))
    // Parcelas futuras não entram na média: só meses que já começaram.
    return { total: resumo(b, mesesDoAno(ano), todos), meses: porMes, comGasto: porMes.filter((x) => x.r.gastos > 0 && x.m <= mesDe(hoje())) }
  }, [b, ano])
  const reservaEm = (m: string) => { const fim = diaNoMes(m, 31); return m > mesDe(hoje()) ? 0 : totalReservado(b, fim) }
  const colunas = (valor: (x: (typeof meses)[number]) => number[]) => meses.map((x) => ({ rotulo: mesCurto(x.m).charAt(0).toUpperCase(), nome: nomeDoMes(x.m), valores: valor(x) }))
  return (
    <>
      <Numeros lista={[
        ['Recebeu', dinheiro(total.entradas)], ['Gastou', dinheiro(total.gastos)], ['Economizou', dinheiro(total.entradas - total.gastos)],
        ['Média mensal de gasto', comGasto.length ? dinheiro(comGasto.reduce((s, x) => s + x.r.gastos, 0) / comGasto.length) : 'Sem dados', comGasto.length ? `${comGasto.length} de 12 meses com registro` : undefined],
        ['Patrimônio estimado hoje', dinheiro(saldoTotal(b) + totalReservado(b) - faturas(b).reduce((s, f) => s + f.pendente, 0)), 'contas + reservas − cartões'],
      ]} />
      <Colunas titulo="Entradas e gastos por mês" series={['Entradas', 'Gastos']} formato={dinheiro} dados={colunas((x) => [x.r.entradas, x.r.gastos])} />
      <Colunas titulo="Total guardado no fim de cada mês" formato={dinheiro} dados={colunas((x) => [reservaEm(x.m)])} />
      {total.porCategoria.length > 0 && <Secao titulo="Para onde foi"><Barras dados={barras(total.porCategoria)} /></Secao>}
    </>
  )
}

export function TelaFatura({ cartao, mes }: { cartao: string; mes: string }) {
  const b = useBanco()
  const c = achar(b, 'cartoes', cartao)
  if (!c || !/^\d{4}-\d{2}$/.test(mes)) return <Cabeca titulo="Fatura não encontrada" />
  const f = fatura(b, c, mes)
  const pagamentos = listar(b, 'pagamentos').filter((p) => p.dados.cartao === c.id && p.dados.fatura === mes)
  return (
    <>
      <Cabeca titulo={dinheiro(f.total)} numeral={`${c.dados.nome}, fatura de ${nomeDoMes(mes)}`} />
      <Numeros lista={[['Situação', f.situacao], ['Falta pagar', dinheiro(f.pendente), f.pago > f.total ? `${dinheiro(f.pago - f.total)} pagos a mais` : undefined], ['Fecha em', dataCurta(f.fechaEm)], ['Vence em', dataCurta(f.venceEm)]]} />
      {f.pendente > 0 && <div className="linha-botoes"><button className="botao" onClick={() => abrirFormulario({ colecao: 'pagamentos', iniciais: { cartao: c.id, fatura: mes, valor: f.pendente } })}>Registrar pagamento</button></div>}
      <Secao titulo="Compras">
        {f.parcelas.length ? (
          <ul className="itens">{f.parcelas.map((p) => <li key={p.compra.id}><a className="corpo" href={`#/r/${p.compra.id}`}><span className="texto"><span className="t">{p.compra.dados.descricao}</span><span className="s">{[dataCurta(p.compra.dados.data), p.total > 1 && `parcela ${p.numero} de ${p.total}`, p.compra.dados.categoria].filter(Boolean).join(' · ')}</span></span><span className="v num">{dinheiro(p.valor)}</span></a></li>)}</ul>
        ) : <p className="vazio">Nenhuma compra nesta fatura.</p>}
      </Secao>
      {pagamentos.length > 0 && <Secao titulo="Pagamentos"><ul className="itens">{pagamentos.map((p) => <li key={p.id}><a className="corpo" href={`#/r/${p.id}`}><span className="texto">{dataCurta(p.dados.data)}</span><span className="v num">{dinheiro(p.dados.valor)}</span></a></li>)}</ul></Secao>}
    </>
  )
}
