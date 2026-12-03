import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Texto com formatação simples (negrito, listas, links). Não executa HTML colado. */
export function Markdown({ texto, className }: { texto: string; className?: string }) {
  if (!texto.trim()) return <p className="text-sm text-cinza-escuro">—</p>
  return (
    <div className={`md ${className ?? ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {texto}
      </ReactMarkdown>
    </div>
  )
}
