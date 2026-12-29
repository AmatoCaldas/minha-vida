import { useEffect, useState } from 'react'
import { lerArquivo } from '../dados/arquivos'
import type { RefArquivo } from '../dados/tipos'
import { avisar, Folha, Icone } from './base'

function useUrl(id?: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return setUrl(null)
    let atual: string | null = null
    let vivo = true
    lerArquivo(id).then((b) => {
      if (!vivo || !b) return
      atual = URL.createObjectURL(b)
      setUrl(atual)
    }, console.error)
    return () => {
      vivo = false
      if (atual) URL.revokeObjectURL(atual)
    }
  }, [id])
  return url
}

export const Imagem = ({ arquivo, alt }: { arquivo?: RefArquivo; alt: string }) => {
  const url = useUrl(arquivo?.id)
  return url ? <img src={url} alt={alt} /> : null
}

/** Entrega um arquivo pela folha de compartilhamento do iPhone; no computador, baixa. */
export async function entregar(blob: Blob, nome: string): Promise<void> {
  const arquivo = new File([blob], nome, { type: blob.type })
  const toque = matchMedia('(pointer: coarse)').matches
  if (toque && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] })
      return
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw new Error('Nada foi salvo.')
    }
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: nome })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function Arquivos({ lista }: { lista: readonly RefArquivo[] }) {
  const [aberto, setAberto] = useState<RefArquivo | null>(null)
  const ehFoto = (a: RefArquivo) => a.tipo.startsWith('image/')
  const abrir = async (a: RefArquivo) => {
    if (ehFoto(a) || a.tipo.startsWith('video/')) return setAberto(a)
    const blob = await lerArquivo(a.id)
    if (!blob) return avisar('Este arquivo não está mais no aparelho.')
    await entregar(blob, a.nome).catch(() => undefined)
  }
  return (
    <>
      <div className="fotos">
        {lista.filter(ehFoto).map((a) => <button key={a.id} onClick={() => abrir(a)} aria-label={`Ver ${a.nome}`}><Imagem arquivo={a} alt={a.nome} /></button>)}
      </div>
      {lista.filter((a) => !ehFoto(a)).map((a) => (
        <button key={a.id} className="arquivo" onClick={() => abrir(a)}><Icone nome="anexo" tamanho={18} />{a.nome}</button>
      ))}
      {aberto && <Folha titulo={ehFoto(aberto) ? 'Foto' : 'Vídeo'} aoFechar={() => setAberto(null)}><Midia arquivo={aberto} /></Folha>}
    </>
  )
}

function Midia({ arquivo }: { arquivo: RefArquivo }) {
  const url = useUrl(arquivo.id)
  if (!url) return <p className="leve">Abrindo…</p>
  return arquivo.tipo.startsWith('video/')
    ? <video src={url} controls playsInline style={{ width: '100%' }} />
    : <img src={url} alt={arquivo.nome} style={{ width: '100%' }} />
}
