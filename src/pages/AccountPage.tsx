import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import CoverImage from '../components/CoverImage'
import LoadNotice from '../components/LoadNotice'
import ProtectedRoute from '../components/ProtectedRoute'
import Seo from '../components/Seo'
import { useAuth } from '../context/AuthContext'
import { useShell } from '../context/ShellContext'
import { api } from '../lib/api'
import { sizedImage } from '../lib/sizedImage'
import type { AccountOverview, SessionUser } from '../types/api'

const panel: CSSProperties = { background: 'var(--card,#1a1630)', border: '2.5px solid var(--bd,#f6f4ff)', borderRadius: 16, boxShadow: '4px 5px 0 var(--hard)' }
const button: CSSProperties = { font: 'inherit', fontSize: 13.5, fontWeight: 700, color: 'var(--tx)', background: 'var(--card,#1a1630)', border: '2px solid var(--bd,#f6f4ff)', borderRadius: 11, padding: '9px 15px', cursor: 'pointer', boxShadow: '2px 2px 0 var(--hard)' }
const quietButton: CSSProperties = { font: 'inherit', fontSize: 13, fontWeight: 700, color: 'var(--tx2)', background: 'none', border: 'none', padding: '8px 6px', cursor: 'pointer', textDecoration: 'underline' }
const note: CSSProperties = { fontSize: 14, lineHeight: 1.6, color: 'var(--tx2)', margin: '0 0 14px' }

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 44 }}>
      <h2 style={{ fontFamily: 'var(--fd)', fontSize: 'clamp(20px,2.6vw,28px)', fontWeight: 800, letterSpacing: '-.03em', margin: '0 0 16px' }}>{title}</h2>
      {children}
    </section>
  )
}

function Wishlist({ games, onRemove }: { games: AccountOverview['wishlist']; onRemove: (slug: string) => void }) {
  if (!games.length) {
    return <p style={note}>Nothing saved yet. Open a game from <Link to="/games" style={{ color: 'var(--cyan-tx)' }}>All Games</Link> and add it to your wishlist.</p>
  }
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,150px),1fr))', gap: 16 }}>
      {games.map((game) => (
        <li key={game.slug} style={{ ...panel, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Link to={`/games/${game.slug}`} style={{ color: 'inherit', textDecoration: 'none', flex: 1 }}>
            <CoverImage src={sizedImage(game.image, 320)} alt="" seed={game.title} className="h-44 w-full object-cover" />
            <span style={{ display: 'block', fontWeight: 700, fontSize: 14, padding: '10px 12px 0' }}>{game.title}</span>
          </Link>
          <button type="button" onClick={() => onRemove(game.slug)} aria-label={`Remove ${game.title} from your wishlist`} style={{ ...quietButton, alignSelf: 'flex-start', padding: '8px 12px 12px' }}>Remove</button>
        </li>
      ))}
    </ul>
  )
}

function Account({ user, onDeleted }: { user: SessionUser; onDeleted: () => void }) {
  const { token, logout } = useAuth()
  const { toast } = useShell()
  const [overview, setOverview] = useState<AccountOverview | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [typedName, setTypedName] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    let ignore = false
    api.fetchAccountOverview(token!)
      .then((loaded) => { if (!ignore) setOverview(loaded) })
      .catch(() => { if (!ignore) setLoadFailed(true) })
    return () => { ignore = true }
  }, [token])

  async function run(action: Promise<unknown>, onDone: () => void) {
    try {
      await action
      onDone()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Something went wrong. Please try again.')
    }
  }

  const change = (next: (current: AccountOverview) => AccountOverview) => () => setOverview((current) => current && next(current))

  const alerts = overview ? [
    ...(overview.dealAlerts ? [{
      key: 'deals',
      label: 'Free games and big discounts',
      stop: () => run(api.unsubscribeFromDealAlerts({}, token), change((now) => ({ ...now, dealAlerts: false })))
    }] : []),
    ...overview.priceAlerts.map(({ id, title }) => ({
      key: id,
      label: `Price drops on ${title}`,
      stop: () => run(api.deletePriceAlert(id, token!), change((now) => ({ ...now, priceAlerts: now.priceAlerts.filter((alert) => alert.id !== id) })))
    })),
    ...overview.tournamentAlerts.map(({ id, title }) => ({
      key: id,
      label: title ? `Tournaments for ${title}` : 'All tournaments',
      stop: () => run(api.deleteTournamentSubscription(id, token!), change((now) => ({ ...now, tournamentAlerts: now.tournamentAlerts.filter((alert) => alert.id !== id) })))
    }))
  ] : []

  function saveExport(stored: unknown) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(stored, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'playwise-my-data.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function handleDelete(event: FormEvent) {
    event.preventDefault()
    setIsDeleting(true)
    await run(api.deleteAccount({ username: typedName }, token!), () => {
      window.localStorage.clear()
      onDeleted()
      logout()
    })
    setIsDeleting(false)
  }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '46px 26px 0' }}>
      <h1 style={{ fontFamily: 'var(--fd)', fontSize: 'clamp(34px,5vw,54px)', lineHeight: 1.05, fontWeight: 800, letterSpacing: '-.04em', margin: 0, overflowWrap: 'anywhere' }}>{user.username}</h1>
      <p style={{ ...note, margin: '12px 0 18px', overflowWrap: 'anywhere' }}>{user.email}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="press" style={button} onClick={() => void run(api.forgotPassword({ email: user.email }), () => toast('Check your email for a link to change your password.'))}>Change password</button>
        <button type="button" className="press" style={button} onClick={logout}>Log out</button>
      </div>

      {!overview ? (
        <div style={{ marginTop: 44 }}><LoadNotice state={loadFailed ? 'failed' : 'loading'} what="your wishlist and alerts" /></div>
      ) : (
        <>
          <Section title="Wishlist">
            <Wishlist
              games={overview.wishlist}
              onRemove={(slug) => void run(api.removeFavorite(slug, token!), change((now) => ({ ...now, wishlist: now.wishlist.filter((game) => game.slug !== slug) })))}
            />
          </Section>

          <Section title="Email alerts">
            {alerts.length ? (
              <ul style={{ ...panel, listStyle: 'none', margin: 0, padding: '6px 18px' }}>
                {alerts.map(({ key, label, stop }, i) => (
                  <li key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: i ? '2px solid var(--line)' : 'none' }}>
                    <span style={{ fontSize: 14.5, fontWeight: 600 }}>{label}</span>
                    <button type="button" style={quietButton} aria-label={`Turn off: ${label}`} onClick={() => void stop()}>Turn off</button>
                  </li>
                ))}
              </ul>
            ) : <p style={note}>You have no alerts on. You can set them on the <Link to="/deals" style={{ color: 'var(--cyan-tx)' }}>Deals</Link> and <Link to="/tournaments" style={{ color: 'var(--cyan-tx)' }}>Tournaments</Link> pages, or on any game.</p>}
          </Section>
        </>
      )}

      <Section title="Your data">
        <p style={note}>Download a file with everything PlayWise has stored about your account.</p>
        <button type="button" className="press" style={button} onClick={() => void api.exportAccount(token!).then(saveExport).catch((error: Error) => toast(error.message))}>Download my data</button>
      </Section>

      <Section title="Delete account">
        <p style={note}>This removes your account, wishlist, comments, reactions and alerts for good. It can't be undone.</p>
        <form onSubmit={(event) => void handleDelete(event)} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12 }}>
          <label style={{ fontSize: 13.5, fontWeight: 600, flex: '1 1 220px', maxWidth: 320 }}>
            Type {user.username} to confirm
            <input value={typedName} onChange={(event) => setTypedName(event.target.value)} autoComplete="off" style={{ display: 'block', width: '100%', marginTop: 7, font: 'inherit', fontSize: 15, color: 'var(--tx)', background: 'var(--card,#1a1630)', border: '2px solid var(--line2,#3a3460)', borderRadius: 11, padding: '10px 13px' }} />
          </label>
          <button type="submit" className="press" disabled={isDeleting || typedName !== user.username} style={{ ...button, color: '#fff', background: 'var(--pink-bg)', opacity: isDeleting || typedName !== user.username ? 0.5 : 1 }}>
            {isDeleting ? 'Deleting...' : 'Delete my account'}
          </button>
        </form>
      </Section>
    </div>
  )
}

export default function AccountPage() {
  const { user } = useAuth()
  const [isDeleted, setIsDeleted] = useState(false)

  return (
    <>
      <Seo title="Your account | PlayWise" noIndex />
      {isDeleted ? (
        <article className="policy">
          <h1>Your account is deleted</h1>
          <p className="policy-intro" style={{ marginTop: 22 }}>Everything tied to it is gone from PlayWise. Thanks for trying it out.</p>
        </article>
      ) : (
        <ProtectedRoute>{user && <Account user={user} onDeleted={() => setIsDeleted(true)} />}</ProtectedRoute>
      )}
    </>
  )
}
