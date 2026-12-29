import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource-variable/instrument-sans/wght.css'
import './estilo.css'
import { Component, type ReactNode, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { gerarBackup } from './dados/backup'
import { carregar } from './dados/loja'
import { entregar } from './ui/arquivo'

/** Se uma tela quebrar, os dados continuam salvos: oferece caminho de volta e backup. */
class Protecao extends Component<{ children: ReactNode }, { erro: Error | null; copia: Blob | null }> {
  state = { erro: null as Error | null, copia: null as Blob | null }
  static getDerivedStateFromError = (erro: Error) => ({ erro })
  componentDidCatch(erro: Error) {
    console.error(erro)
    gerarBackup().then((copia) => this.setState({ copia }), console.error)
  }
  render() {
    const { erro, copia } = this.state
    if (!erro) return this.props.children
    return (
      <main>
        <h1>Esta tela não abriu.</h1>
        <p style={{ margin: '14px 0' }}>Seus dados continuam guardados. Volte ao início e, se acontecer de novo, salve um backup.</p>
        <div className="linha-botoes">
          <button className="botao" onClick={() => { location.hash = '#/'; location.reload() }}>Voltar ao início</button>
          {copia && <button className="botao leve-b" onClick={() => entregar(copia, 'minha-vida-emergencia.json').catch(console.error)}>Salvar backup</button>}
        </div>
        <p className="aviso">{erro.message}</p>
      </main>
    )
  }
}

const raiz = createRoot(document.getElementById('raiz')!)
// Pede ao sistema para não descartar os dados quando faltar espaço.
navigator.storage?.persist?.().catch(() => undefined)
carregar().then(
  () => raiz.render(<StrictMode><Protecao><App /></Protecao></StrictMode>),
  (e: unknown) => {
    console.error(e)
    raiz.render(<main><h1>Não consegui abrir seus dados.</h1><p style={{ marginTop: 14 }}>Feche o app e abra de novo. Se estiver em navegação privada, use uma janela normal: nela o iPhone não deixa guardar nada.</p></main>)
  },
)
