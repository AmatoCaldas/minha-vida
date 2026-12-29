import { useBanco } from '../dados/loja'
import { listar, type Banco, type Registro } from '../dados/tipos'
import { colecao } from '../modelo'
import { anoDe, hoje, mesDe, mesesDoAno } from '../regras/datas'
import { resumo } from '../regras/financeiro'
import { dataCurta, dinheiro, nomeDoMes, numero, duracao } from '../regras/formato'
import { medir } from '../regras/metas'
import { mediaRecente, minutosDeSono } from '../regras/saude'
import { Cabeca, Numeros, Secao, type Numero } from '../ui/base'
import { abrirFormulario } from '../ui/formulario'
import { ir } from '../rotas'

const noAno = (b: Banco, c: string, campo: string, ano: number, filtro: (r: Registro) => boolean = () => true) =>
  listar(b, c).filter((r) => r.dados[campo] && anoDe(r.dados[campo]) === ano && filtro(r))

/** Marcos do ano, em ordem: o que foi anotado e o que os registros contam sozinhos. */
function marcos(b: Banco, ano: number): { data: string; titulo: string; tipo: string; id: string }[] {
  const itens = (c: string, campo: string, tipo: string, filtro?: (r: Registro) => boolean) =>
    noAno(b, c, campo, ano, filtro).map((r) => ({ data: r.dados[campo] as string, titulo: colecao(c).titulo(r.dados, b), tipo, id: r.id }))
  return [
    ...itens('acontecimentos', 'data', 'Acontecimento'),
    ...itens('viagens', 'ida', 'Viagem', (r) => r.dados.ida <= hoje()),
    ...itens('livros', 'termino', 'Livro lido', (r) => r.dados.status === 'Lido' && (r.dados.favorito || r.dados.nota === 5)),
    ...itens('filmes', 'data', 'Filme favorito', (r) => !!r.dados.favorito),
    ...itens('projetos', 'conclusao', 'Projeto concluído', (r) => r.dados.status === 'Concluído'),
    ...itens('memorias', 'data', 'Memória'),
  ].sort((x, y) => x.data.localeCompare(y.data))
}

export function TelaRetrospectiva({ ano }: { ano: number }) {
  const b = useBanco()
  const p = { de: `${ano}-01-01`, ate: `${ano}-12-31` }
  const antes = { de: `${ano - 1}-01-01`, ate: `${ano - 1}-12-31` }
  const comparar = (nome: string, fonte: string, formato: (n: number) => string = (n) => numero(Math.round(n))): Numero => {
    const passado = medir(b, fonte, antes)
    return [nome, formato(medir(b, fonte, p)), passado ? `${formato(passado)} em ${ano - 1}` : undefined]
  }
  const horas = (n: number) => duracao(n * 60)
  const fin = resumo(b, mesesDoAno(ano))
  const sono = mediaRecente(listar(b, 'sono'), (r) => minutosDeSono(r.dados as { dormiu: string; acordou: string }), 366, p.ate)
  const notas = noAno(b, 'avaliacoes', 'data', ano, (r) => typeof r.dados.nota === 'number')
  const linha = marcos(b, ano)
  const meses = mesesDoAno(ano).filter((m) => linha.some((x) => mesDe(x.data) === m))
  return (
    <>
      <Cabeca titulo={<>O ano de <em>{ano}</em></>} texto={ano === anoDe(hoje()) ? 'Ainda em escrita: os números mudam até 31 de dezembro.' : undefined} />
      <div className="fichas">{[ano - 1, ano + 1].filter((a) => a <= anoDe(hoje())).map((a) => <button key={a} className="ficha" onClick={() => ir(`retrospectiva/${a}`)}>{a}</button>)}</div>
      <Secao titulo="Corpo e hábitos"><Numeros lista={[comparar('Treinos', 'Treinos'), comparar('Hábitos cumpridos', 'Hábitos cumpridos'), sono && ['Sono médio', duracao(sono.media), `${sono.dias} noites registradas`], ['Refeições registradas', numero(noAno(b, 'refeicoes', 'data', ano).length)]]} /></Secao>
      <Secao titulo="Estudos"><Numeros lista={[comparar('Horas de estudo', 'Horas de estudo', horas), comparar('Só para a OAB', 'Horas de estudo da OAB', horas), comparar('Questões da OAB', 'Questões da OAB'), ['Avaliações com nota', numero(notas.length)]]} /></Secao>
      <Secao titulo="Cultura"><Numeros lista={[comparar('Livros', 'Livros lidos'), comparar('Páginas', 'Páginas lidas'), comparar('Filmes', 'Filmes assistidos')]} /></Secao>
      <Secao titulo="Dinheiro"><Numeros lista={[['Entrou', dinheiro(fin.entradas)], ['Gastou', dinheiro(fin.gastos), fin.porCategoria[0] && `mais em ${fin.porCategoria[0].nome.toLowerCase()}`], ['Guardou em reservas', dinheiro(fin.guardado)]]} /></Secao>
      <Secao titulo="Escrita e fé"><Numeros lista={[['Capítulos concluídos até hoje', numero(listar(b, 'capitulos').filter((c) => c.dados.status === 'Concluído').length)], ['Dias de diário espiritual', numero(new Set(noAno(b, 'diario', 'data', ano).map((d) => d.dados.data)).size)]]} /></Secao>
      <Secao titulo="Linha do tempo" acao={<button onClick={() => abrirFormulario({ colecao: 'acontecimentos', iniciais: ano === anoDe(hoje()) ? undefined : { data: `${ano}-01-01` } })}>Incluir momento</button>}>
        {!linha.length && <p className="vazio">Viagens, livros marcantes e conquistas aparecem aqui. Você também pode incluir momentos à mão.</p>}
        {meses.map((m) => (
          <div key={m} style={{ marginTop: 18 }}>
            <h3 className="maiuscula">{nomeDoMes(m).replace(/ de \d+/, '')}</h3>
            <ul className="itens">{linha.filter((x) => mesDe(x.data) === m).map((x) => <li key={x.id}><a className="corpo" href={`#/r/${x.id}`}><span className="texto"><span className="t">{x.titulo}</span><span className="s">{dataCurta(x.data)} · {x.tipo}</span></span></a></li>)}</ul>
          </div>
        ))}
      </Secao>
      <div className="linha-botoes"><button className="botao leve-b" onClick={() => print()}>Imprimir ou salvar em PDF</button></div>
    </>
  )
}
