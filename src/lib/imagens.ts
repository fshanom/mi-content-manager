/**
 * Reduz a imagem antes de enviar (máx. 1600px no maior lado), em WebP — ou JPEG, onde o
 * navegador não gera WebP (Safari antigo). GIF vai como está (pra não perder a animação).
 */
export async function reduzirImagem(arquivo: File, maximo = 1600, qualidade = 0.82): Promise<{ blob: Blob; extensao: string }> {
  if (arquivo.type === 'image/gif') return { blob: arquivo, extensao: 'gif' }
  const bitmap = await createImageBitmap(arquivo)
  const escala = Math.min(1, maximo / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * escala)
  canvas.height = Math.round(bitmap.height * escala)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const gerar = (tipo: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, qualidade))
  const webp = await gerar('image/webp')
  if (webp && webp.type === 'image/webp') return { blob: webp, extensao: 'webp' }
  const jpeg = await gerar('image/jpeg')
  if (!jpeg) throw new Error('não deu pra processar a imagem')
  return { blob: jpeg, extensao: 'jpg' }
}

/** Arquivos de imagem de um colar (Ctrl+V) ou arrastar. */
export const imagensDe = (lista: FileList | null | undefined) => Array.from(lista ?? []).filter((f) => f.type.startsWith('image/'))

export const formatarBytes = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : n < 1024 ** 3 ? `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`
