import { useId, useRef, useState, type ReactNode } from 'react'

function highlight(text: string): ReactNode[] {
  const result: ReactNode[] = []
  const pattern = /"(?:\\.|[^"\\])*"(?:\s*(?=:))?|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
  let offset = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index
    result.push(text.slice(offset, index))
    const token = match[0]
    const type = token.startsWith('"') ? text.slice(index + token.length).trimStart().startsWith(':') ? 'key' : 'string' : /^-?\d/.test(token) ? 'number' : 'literal'
    result.push(<span key={index} className={`json-${type}`}>{token}</span>)
    offset = index + token.length
  }
  result.push(text.slice(offset), '\n')
  return result
}

export default function JsonBodyEditor({ value, onChange }: { value: unknown; onChange: (value: unknown) => void }) {
  const id = useId()
  const [text, setText] = useState(() => value === undefined ? '{}' : JSON.stringify(value, null, 2))
  const [error, setError] = useState('')
  const highlighted = useRef<HTMLPreElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  return (
    <div className="response-body-field">
      <label className="field-label" htmlFor={id}>Response body (JSON)</label>
      <div className={`code-editor${error ? ' has-error' : ''}`}>
        <div className="code-gutter" aria-hidden="true" ref={gutter}>{text.split('\n').map((_, i) => i + 1).join('\n')}</div>
        <div className="code-surface">
          <pre className="code-highlight" aria-hidden="true" ref={highlighted}>{highlight(text)}</pre>
          <textarea id={id} className="code-textarea" spellCheck={false} autoCapitalize="off" autoComplete="off" wrap="off" value={text} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} onScroll={(e) => {
            if (highlighted.current) { highlighted.current.scrollTop = e.currentTarget.scrollTop; highlighted.current.scrollLeft = e.currentTarget.scrollLeft }
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
          }} onChange={(e) => {
            const next = e.target.value
            setText(next)
            try { const parsed: unknown = JSON.parse(next); setError(''); onChange(parsed) }
            catch (cause) { setError(`Response body: ${cause instanceof Error ? cause.message : 'Invalid JSON.'} Use double quotes, remove trailing commas, and close all braces and brackets. Your draft is kept until the JSON is valid.`) }
          }} />
        </div>
      </div>
      {error && <p className="inline-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  )
}
