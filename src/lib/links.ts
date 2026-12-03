/** Reconhece o serviço de um link de material (Drive, Dropbox…) pra mostrar ícone, nome e prévia. */

export type Servico = 'drive' | 'docs' | 'dropbox' | 'wetransfer' | 'icloud' | 'frameio' | 'canva' | 'outro'

export const ROTULO_SERVICO: Record<Servico, string> = {
  drive: 'Google Drive',
  docs: 'Google Docs',
  dropbox: 'Dropbox',
  wetransfer: 'WeTransfer',
  icloud: 'iCloud',
  frameio: 'Frame.io',
  canva: 'Canva',
  outro: 'Link',
}

export interface InfoLink {
  servico: Servico
  /** ID do arquivo no Drive (só pra arquivos, não pastas): permite miniatura e "Ver aqui". */
  driveId: string | null
  pasta: boolean
}

export function analisarLink(url: string): InfoLink {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return { servico: 'outro', driveId: null, pasta: false }
  }
  const host = u.hostname.replace(/^www\./, '')
  if (host === 'drive.google.com') {
    const pasta = /\/folders\//.test(u.pathname)
    const doCaminho = u.pathname.match(/\/file\/d\/([\w-]{10,})/)?.[1]
    const daQuery = u.searchParams.get('id')
    const driveId = pasta ? null : (doCaminho ?? (daQuery && /^[\w-]{10,}$/.test(daQuery) ? daQuery : null))
    return { servico: 'drive', driveId, pasta }
  }
  if (host === 'docs.google.com') return { servico: 'docs', driveId: null, pasta: false }
  if (host.endsWith('dropbox.com')) return { servico: 'dropbox', driveId: null, pasta: /\/(scl\/fo|sh)\//.test(u.pathname) }
  if (host === 'we.tl' || host.endsWith('wetransfer.com')) return { servico: 'wetransfer', driveId: null, pasta: false }
  if (host.endsWith('icloud.com')) return { servico: 'icloud', driveId: null, pasta: false }
  if (host === 'f.io' || host.endsWith('frame.io')) return { servico: 'frameio', driveId: null, pasta: false }
  if (host.endsWith('canva.com')) return { servico: 'canva', driveId: null, pasta: false }
  return { servico: 'outro', driveId: null, pasta: false }
}

/** Miniatura do arquivo no Drive (só aparece se o arquivo estiver compartilhado por link). */
export const miniaturaDrive = (id: string) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`
/** Player do Drive pra abrir dentro do app. */
export const previaDrive = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`
