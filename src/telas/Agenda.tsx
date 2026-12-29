import { useMemo, useState } from 'react'
import { useBanco, useConfig } from '../dados/loja'
import { eventos, type Evento } from '../regras/agenda'
import { diasEntre, hoje, inicioDaSemana, intervalo, mesDe, somarDias, somarMeses } from '../regras/datas'
import { dataLonga, nomeDoMes } from '../regras/formato'
import { gerarIcs } from '../regras/ics'
import { entregar } from '../ui/arquivo'
import { avisar, Cabeca, Icone, tentar } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { lembretesAtivos } from './Ajustes'
import { LinhaEvento } from './Painel'

type Modo = 'Dia' | 'Semana' | 'Mês'
const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export function TelaAgenda() {
  const banco = useBanco()
  const config = useConfig()
  const [modo, setModo] = useState<Modo>('Mês')
  const [dia, setDia] = useState(hoje())
  const [origem, setOrigem] = useState('')

  const inicio = modo === 'Dia' ? dia : modo === 'Semana' ? inicioDaSemana(dia) : inicioDaSemana(`${mesDe(dia)}-01`)
  const fim = modo === 'Dia' ? dia : modo === 'Semana' ? somarDias(inicio, 6) : somarDias(inicio, 41)
  const todos = useMemo(() => eventos(banco, inicio, fim), [banco, inicio, fim])
  const origens = [...new Set(todos.map((e) => e.origem))]
  const lista = origem && origens.includes(origem) ? todos.filter((e) => e.origem === origem) : todos
  const porDia = Map.groupBy ? Map.groupBy(lista, (e) => e.data) : lista.reduce((m, e) => m.set(e.data, [...(m.get(e.data) ?? []), e]), new Map<string, Evento[]>())

  const andar = (n: number) => {
    if (modo !== 'Mês') return setDia(somarDias(dia, n * (modo === 'Dia' ? 1 : 7)))
    const mes = somarMeses(mesDe(dia), n)
    setDia(mes === mesDe(hoje()) ? hoje() : `${mes}-01`)
  }
  const mandar = () => tentar(async () => {
    const ativos = lembretesAtivos(config)
    const futuros = eventos(banco, hoje(), somarDias(hoje(), 90)).filter((e) => !e.concluido && ativos[e.colecao]?.ativo)
    if (!futuros.length) return avisar('Não há eventos nos próximos 90 dias.')
    const ics = gerarIcs(futuros, (e) => (e.inicio ? e.lembrete ?? 60 : (ativos[e.colecao]?.dias ?? 0) * 1440))
    await entregar(new Blob([ics], { type: 'text/calendar' }), 'minha-vida.ics')
  })
  const titulo = modo === 'Mês' ? nomeDoMes(mesDe(dia)) : modo === 'Dia' ? dataLonga(dia) : `${Number(inicio.slice(8))} a ${Number(fim.slice(8))} de ${nomeDoMes(mesDe(fim))}`
  const mostrarDias = modo === 'Semana' ? intervalo(inicio, fim) : [dia]

  return (
    <>
      <Cabeca titulo="Agenda" semVoltar />
      <div className="fichas" style={{ marginBottom: 14 }}>
        {(['Dia', 'Semana', 'Mês'] as const).map((m) => <button key={m} className="ficha" aria-pressed={modo === m} onClick={() => setModo(m)}>{m}</button>)}
        {dia !== hoje() && <button className="ficha" onClick={() => setDia(hoje())}>Ir para hoje</button>}
      </div>
      <div className="mes-nav">
        <button aria-label="Anterior" onClick={() => andar(-1)}><Icone nome="esquerda" /></button>
        <h2>{titulo}</h2>
        <button aria-label="Próximo" onClick={() => andar(1)}><Icone nome="direita" /></button>
      </div>
      {modo === 'Mês' && (
        <div className="calendario">
          {LETRAS.map((l, i) => <span key={i} aria-hidden="true">{l}</span>)}
          {intervalo(inicio, fim).slice(0, diasEntre(inicio, `${somarMeses(mesDe(dia), 1)}-01`) > 35 ? 42 : 35).map((d) => {
            const n = porDia.get(d)?.length ?? 0
            return (
              <button key={d} aria-pressed={d === dia} aria-label={`${dataLonga(d)}, ${n} eventos`} className={`num${mesDe(d) !== mesDe(dia) ? ' fora' : ''}${d === hoje() ? ' hoje' : ''}`} onClick={() => setDia(d)}>
                {Number(d.slice(8))}<div className="pontos">{Array.from({ length: Math.min(3, n) }, (_, i) => <i key={i} />)}</div>
              </button>
            )
          })}
        </div>
      )}
      {origens.length > 1 && (
        <div className="filtros" style={{ marginTop: 12 }}>
          <button className="ficha" aria-pressed={!origem} onClick={() => setOrigem('')}>Tudo</button>
          {origens.map((o) => <button key={o} className="ficha" aria-pressed={origem === o} onClick={() => setOrigem(o)}>{o}</button>)}
        </div>
      )}
      {mostrarDias.map((d) => (
        <section key={d} className="secao" style={{ marginTop: 22 }}>
          <header><h3 className="maiuscula">{dataLonga(d)}</h3><button onClick={() => abrirFormulario({ colecao: 'compromissos', iniciais: { data: d } })}>Incluir</button></header>
          {porDia.get(d)?.length ? <ul className="itens">{porDia.get(d)!.map((e) => <LinhaEvento key={e.registroId + e.titulo} e={e} banco={banco} />)}</ul> : <p className="vazio" style={{ paddingTop: 12 }}>Livre.</p>}
        </section>
      ))}
      <div className="painel-fundo">
        <p>Para receber alertas com o app fechado, mande os próximos 90 dias para o Calendário do iPhone.</p>
        <p className="aviso">É uma cópia: mudanças feitas aqui depois não chegam lá sozinhas. Use um calendário separado, para poder apagar e mandar de novo sem repetir eventos.</p>
        <div className="linha-botoes"><button className="botao leve-b" onClick={mandar}>Mandar para o Calendário</button></div>
      </div>
    </>
  )
}
