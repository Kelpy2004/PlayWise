import { useEffect, useState, type FormEvent } from 'react'

import LoadNotice, { type LoadState } from '../components/LoadNotice'
import PageSeo from '../components/PageSeo'

interface Parameter {
  name: string
  in: 'path' | 'query'
  description?: string
  example?: string | number
  schema: { enum?: string[]; default?: string | number }
}

interface Operation {
  summary: string
  description: string
  parameters?: Parameter[]
}

interface ApiSpec {
  info: { description: string }
  servers: { url: string }[]
  paths: Record<string, { get: Operation }>
}

interface Answer {
  status: number
  ms: number
  body: string
}

const SHOWN_CHARACTERS = 4000
const card = { background: 'var(--card,#1a1630)', border: '2.5px solid var(--bd,#f6f4ff)', borderRadius: 16 } as const
const field = { font: 'inherit', fontSize: 14, width: '100%', color: 'var(--tx,#f6f4ff)', background: 'var(--bg,#0b0a12)', border: '2px solid var(--line2,#3a3460)', borderRadius: 10, padding: '9px 11px' } as const
const code = { fontFamily: 'var(--fm)', fontSize: 13, overflowWrap: 'anywhere' } as const

function buildUrl(base: string, path: string, parameters: Parameter[], values: Record<string, string>) {
  const query = new URLSearchParams()
  let url = base + path
  for (const { name, in: place } of parameters) {
    const value = values[name].trim()
    if (place === 'path') url = url.replace(`{${name}}`, encodeURIComponent(value))
    else if (value) query.set(name, value)
  }
  return query.size ? `${url}?${query}` : url
}

async function callApi(url: string): Promise<Answer> {
  const startedAt = performance.now()
  const response = await fetch(url)
  const body = JSON.stringify(await response.json(), null, 2)
  return { status: response.status, ms: Math.round(performance.now() - startedAt), body }
}

function Endpoint({ base, path, operation }: { base: string; path: string; operation: Operation }) {
  const parameters = operation.parameters || []
  const [values, setValues] = useState(() => Object.fromEntries(parameters.map((p) => [p.name, String(p.example ?? '')])))
  const [answer, setAnswer] = useState<Answer | 'loading' | 'failed' | null>(null)
  const url = buildUrl(base, path, parameters, values)

  const tryIt = async (event: FormEvent) => {
    event.preventDefault()
    setAnswer('loading')
    setAnswer(await callApi(url).catch(() => 'failed' as const))
  }

  return (
    <section style={{ ...card, padding: '20px 22px', boxShadow: '5px 5px 0 var(--hard)' }}>
      <h2 style={{ fontFamily: 'var(--fd)', fontSize: 21, fontWeight: 800, letterSpacing: '-.02em', margin: 0 }}>{operation.summary}</h2>
      <div style={{ ...code, color: 'var(--cyan-tx)', fontWeight: 700, marginTop: 8 }}>GET {base}{path}</div>
      <p style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--tx2,#aaa3c6)', margin: '10px 0 0' }}>{operation.description}</p>

      <form onSubmit={tryIt} style={{ marginTop: 16 }}>
        {parameters.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,190px),1fr))', gap: 12, marginBottom: 14 }}>
            {parameters.map((p) => (
              <label key={p.name} style={{ fontSize: 13, color: 'var(--tx2,#aaa3c6)' }}>
                <span style={{ ...code, display: 'block', fontWeight: 700, color: 'var(--tx,#f6f4ff)', marginBottom: 5 }}>{p.name}</span>
                {p.schema.enum ? (
                  <select value={values[p.name]} onChange={(event) => setValues({ ...values, [p.name]: event.target.value })} style={field}>
                    <option value="">any</option>
                    {p.schema.enum.map((option) => <option key={option}>{option}</option>)}
                  </select>
                ) : (
                  <input value={values[p.name]} required={p.in === 'path'} placeholder={String(p.schema.default ?? '')} onChange={(event) => setValues({ ...values, [p.name]: event.target.value })} style={field} />
                )}
                {p.description && <span style={{ display: 'block', marginTop: 5 }}>{p.description}</span>}
              </label>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          <button className="press" disabled={answer === 'loading'} aria-label={`Try it: ${operation.summary}`} style={{ fontFamily: 'var(--fd)', fontSize: 13, fontWeight: 700, color: '#0b0a12', background: 'var(--lime)', border: '2.5px solid var(--bd,#f6f4ff)', borderRadius: 11, padding: '10px 16px', cursor: 'pointer', boxShadow: '3px 3px 0 var(--hard)' }}>Try it</button>
          <span style={{ ...code, color: 'var(--tx2,#aaa3c6)', flex: 1, minWidth: 0 }}>{url}</span>
        </div>
      </form>

      <div role="status" style={{ fontSize: 14, color: 'var(--tx2,#aaa3c6)' }}>
        {answer === 'loading' && <p style={{ margin: '14px 0 0' }}>Waiting for the answer…</p>}
        {answer === 'failed' && <p style={{ margin: '14px 0 0' }}>The API didn't answer. Try again in a minute.</p>}
        {answer && typeof answer === 'object' && (
          <p style={{ margin: '14px 0 0' }}>
            Status {answer.status} in {answer.ms} ms, {Math.max(1, Math.round(answer.body.length / 1024))} KB
            {answer.body.length > SHOWN_CHARACTERS && '. Only the start is shown.'}
          </p>
        )}
      </div>
      {answer && typeof answer === 'object' && (
        <pre tabIndex={0} aria-label="Answer" style={{ ...code, maxHeight: 320, overflow: 'auto', whiteSpace: 'pre-wrap', background: 'var(--bg,#0b0a12)', border: '2px solid var(--line2,#3a3460)', borderRadius: 12, padding: 14, margin: '10px 0 0' }}>{answer.body.slice(0, SHOWN_CHARACTERS)}</pre>
      )}
    </section>
  )
}

export default function DevelopersPage() {
  const [spec, setSpec] = useState<ApiSpec | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('loading')

  useEffect(() => {
    let ignore = false
    fetch('/openapi.json')
      .then((response) => response.json())
      .then((loaded: ApiSpec) => { if (!ignore) setSpec(loaded) })
      .catch(() => { if (!ignore) setLoadState('failed') })
    return () => { ignore = true }
  }, [])

  return (
    <>
      <PageSeo path="/developers" />
      <div style={{ maxWidth: 920, margin: '0 auto', padding: '46px 26px 0' }}>
        <h1 style={{ fontFamily: 'var(--fd)', fontSize: 'clamp(36px,5.2vw,60px)', lineHeight: 1, fontWeight: 800, letterSpacing: '-.04em', margin: 0 }}>PlayWise API</h1>
        {spec ? (
          <>
            <p style={{ fontSize: 17, lineHeight: 1.55, color: 'var(--tx2,#aaa3c6)', maxWidth: '60ch', margin: '18px 0 0' }}>{spec.info.description}</p>
            <p style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--tx2,#aaa3c6)', maxWidth: '60ch', margin: '12px 0 26px' }}>
              Browsers block calls from other websites, so call it from a server or a script. The same list is available as an <a href="/openapi.json" style={{ color: 'var(--cyan-tx)', textDecoration: 'underline' }}>OpenAPI file</a> for tools like Postman.
            </p>
            <div style={{ display: 'grid', gap: 20 }}>
              {Object.entries(spec.paths).map(([path, { get }]) => <Endpoint key={path} base={spec.servers[0].url} path={path} operation={get} />)}
            </div>
          </>
        ) : (
          <div style={{ marginTop: 24 }}><LoadNotice state={loadState} what="the API list" /></div>
        )}
      </div>
    </>
  )
}
