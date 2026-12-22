import { useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'

import Seo from '../components/Seo'
import { api } from '../lib/api'

const ALERTS: Record<string, { name: string; scope: string }> = {
  deals: { name: 'deal alerts', scope: 'Emails about free games and big discounts will stop.' },
  price: { name: 'price alerts', scope: 'This covers every game you set a price alert for.' },
  tournaments: { name: 'tournament alerts', scope: 'This covers every game you follow.' }
}

const introStyle: CSSProperties = { marginTop: 22 }
const buttonStyle: CSSProperties = { fontFamily: 'var(--fd)', fontSize: 14.5, fontWeight: 800, letterSpacing: '-.01em', color: '#0b0a12', background: 'var(--lime)', border: '2.5px solid var(--bd,#f6f4ff)', borderRadius: 12, padding: '13px 22px', marginTop: 12, cursor: 'pointer', boxShadow: '4px 4px 0 var(--hard)', transition: 'transform .1s,box-shadow .1s' }

export default function UnsubscribePage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const alerts = ALERTS[searchParams.get('alerts') || '']

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [stopped, setStopped] = useState<{ email: string; alerts: string } | null>(null)

  async function handleUnsubscribe(linkToken: string) {
    setIsSubmitting(true)
    setError('')
    try {
      setStopped(await api.unsubscribe(linkToken))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function renderContent() {
    if (!token || !alerts) {
      return (
        <>
          <h1>Unsubscribe</h1>
          <p className="policy-intro" style={introStyle}>This link is incomplete. Please open it again from your alert email.</p>
        </>
      )
    }

    if (stopped) {
      return (
        <>
          <h1>You're unsubscribed</h1>
          <p className="policy-intro" style={introStyle}>{stopped.email} won't get {ALERTS[stopped.alerts].name} any more.</p>
        </>
      )
    }

    return (
      <>
        <h1>Stop {alerts.name}?</h1>
        <p className="policy-intro" style={introStyle}>{alerts.scope} You can turn them on again on PlayWise.</p>
        {error ? <p role="alert" style={{ color: 'var(--pink-tx)' }}>{error}</p> : null}
        <button type="button" className="press" disabled={isSubmitting} onClick={() => void handleUnsubscribe(token)} style={{ ...buttonStyle, opacity: isSubmitting ? 0.7 : 1 }}>
          {isSubmitting ? 'Stopping...' : 'Unsubscribe'}
        </button>
      </>
    )
  }

  return (
    <>
      <Seo title="Unsubscribe | PlayWise" noIndex />
      <article className="policy">{renderContent()}</article>
    </>
  )
}
