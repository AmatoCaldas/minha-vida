import { bd } from './banco'
import { novoId } from './loja'
import type { RefArquivo } from './tipos'

const LADO_MAXIMO = 1600
export const LIMITE_MB = 40

/** Reduz fotos grandes: uma foto de iPhone cai de vários MB para algumas centenas de KB. */
async function reduzirImagem(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight))
    const tela = document.createElement('canvas')
    tela.width = Math.round(img.naturalWidth * escala)
    tela.height = Math.round(img.naturalHeight * escala)
    const ctx = tela.getContext('2d')
    if (!ctx) return arquivo
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, tela.width, tela.height)
    ctx.drawImage(img, 0, 0, tela.width, tela.height)
    const reduzida = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.85))
    return reduzida && reduzida.size < arquivo.size ? reduzida : arquivo
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function guardarArquivo(arquivo: File): Promise<RefArquivo> {
  if (arquivo.size > LIMITE_MB * 1024 * 1024) {
    throw new Error(`“${arquivo.name}” passa de ${LIMITE_MB} MB. Guarde no iCloud e cole o link aqui.`)
  }
  const ehFoto = arquivo.type.startsWith('image/') && !/svg|gif/.test(arquivo.type)
  // Formato que o navegador não sabe abrir: guarda o original em vez de recusar.
  const blob = ehFoto ? await reduzirImagem(arquivo).catch(() => arquivo) : arquivo
  const ref: RefArquivo = {
    id: novoId(),
    nome: arquivo.name,
    tipo: blob.type || arquivo.type || 'application/octet-stream',
    tamanho: blob.size,
  }
  await bd.arquivos.add({ ...ref, criadoEm: Date.now(), conteudo: await blob.arrayBuffer() })
  return ref
}

export async function lerArquivo(id: string): Promise<Blob | null> {
  const a = await bd.arquivos.get(id)
  return a ? new Blob([a.conteudo], { type: a.tipo }) : null
}
