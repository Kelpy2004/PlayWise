export type LoadState = 'loading' | 'ready' | 'failed'

// what a list shows when it has no items to render
export default function LoadNotice({ state, what }: { state: LoadState; what: string }) {
  const [title, body] = {
    loading: [`Loading ${what}…`, 'If the server was asleep, this can take up to a minute.'],
    ready: [`No ${what} right now`, 'Check back a little later.'],
    failed: [`Couldn't load ${what}`, 'The server did not answer. Refresh the page to try again.'],
  }[state]

  return (
    <div role="status" style={{ flex: 1, textAlign: 'center', padding: '56px 22px', background: 'var(--card,#1a1630)', border: '2.5px dashed var(--line2,#3a3460)', borderRadius: 18 }}>
      <div style={{ fontFamily: 'var(--fd)', fontSize: 21, fontWeight: 800, letterSpacing: '-.02em' }}>{title}</div>
      <div style={{ fontSize: 14, color: 'var(--tx2,#aaa3c6)', marginTop: 9, lineHeight: 1.5 }}>{body}</div>
    </div>
  )
}
