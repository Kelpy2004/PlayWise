import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import Seo from '../components/Seo'

type Policy = {
  title: string
  description: string
  intro: string
  sections: Array<{ heading: string; body: ReactNode }>
}

const linkStyle = { color: 'var(--cyan-tx)', textDecoration: 'underline' }

const contact = (
  <p>
    Open an issue on <a href="https://github.com/Kelpy2004/PlayWise/issues" target="_blank" rel="noopener noreferrer" style={linkStyle}>GitHub</a>. Issues are public, so please leave your email address and other personal details out of it.
  </p>
)

const POLICIES = {
  privacy: {
    title: 'Privacy',
    description: 'What PlayWise stores about you, why, and which services handle it.',
    intro: 'PlayWise is a free personal project. This page explains what it stores about you and where that goes.',
    sections: [
      {
        heading: 'What PlayWise stores',
        body: (
          <ul>
            <li>If you create an account, your username, your email address and a hashed copy of your password.</li>
            <li>If you sign in with Google, the name, email address and profile picture link on your Google account. PlayWise never sees your Google password.</li>
            <li>The games you favorite, your reactions and your comments. Comments are public and show your name.</li>
            <li>If you ask for alerts, your email address, what you asked to hear about and a record of the emails sent. This applies without an account too.</li>
            <li>Some of what you do on the site, such as the game pages you open, and any errors you run into. This is saved with a random ID from your browser, and with your account if you're signed in.</li>
            <li>Server logs, which include your IP address, your browser type and the address of each request.</li>
          </ul>
        )
      },
      {
        heading: 'What it is used for',
        body: <p>It's used to run your account, send the alerts you asked for, fix problems and limit abuse. PlayWise shows no ads and doesn't sell your data.</p>
      },
      {
        heading: 'The assistant',
        body: <p>When you ask the assistant something, your messages and the page you're on go to Google Gemini, which writes the reply. PlayWise doesn't save the chat. Please don't type personal details into it.</p>
      },
      {
        heading: 'Services that handle this data',
        body: (
          <ul>
            <li>Vercel hosts the website and Render hosts the server.</li>
            <li>Supabase hosts the database.</li>
            <li>Brevo sends the emails.</li>
            <li>Google handles Google sign-in and the assistant.</li>
            <li>Sentry can receive error reports from the server.</li>
            <li>Game pictures load from other sites, such as IGDB and the stores. Those sites can see your IP address.</li>
          </ul>
        )
      },
      {
        heading: 'Removing your data',
        body: (
          <>
            <p>On <Link to="/account" style={linkStyle}>your account page</Link> you can see your wishlist and alerts, download what PlayWise stores about you, and delete your account. Deleting it removes your comments, reactions, wishlist, alerts and saved activity.</p>
            <p>Alerts you set up without signing in aren't tied to an account. Every alert email has an unsubscribe link that turns them off.</p>
            <p>There's no button yet to delete a single comment. Contact me and I'll do it for you. Nothing is deleted automatically, so your data stays until it's removed.</p>
          </>
        )
      },
      { heading: 'Contact', body: contact }
    ]
  },
  terms: {
    title: 'Terms',
    description: 'What to expect from PlayWise, and what it asks of you.',
    intro: 'PlayWise is a free personal project. By using it, you agree to the points below.',
    sections: [
      {
        heading: 'Prices and dates',
        body: <p>Prices, free games, tournament times and news come from other sites. They can be late or wrong, so check the store or the organizer's page before you buy or plan anything. PlayWise doesn't sell games. Anything you buy is between you and the store.</p>
      },
      {
        heading: 'Recommendations and the assistant',
        body: <p>Buy or wait signals, game recommendations and the assistant's answers are generated automatically. Treat them as suggestions, because they can be wrong.</p>
      },
      {
        heading: 'Your account',
        body: <p>Keep your password to yourself. Don't post abusive or illegal comments, send spam, or try to break or overload the site. Accounts and comments that do can be removed.</p>
      },
      {
        heading: 'Availability',
        body: <p>PlayWise is provided as it is. It can be slow, go offline, change or shut down without notice, and alerts can arrive late or not at all.</p>
      },
      {
        heading: 'Game names and artwork',
        body: <p>Game names, artwork and logos belong to their owners. PlayWise isn't run or endorsed by any of the stores, publishers or tournament organizers it lists.</p>
      },
      { heading: 'Contact', body: contact }
    ]
  },
  cookies: {
    title: 'Cookie Policy',
    description: 'PlayWise sets no cookies. This page lists what it saves in your browser.',
    intro: "PlayWise doesn't set any cookies. It saves a few things in your browser's own storage so the site works.",
    sections: [
      {
        heading: 'What your browser saves',
        body: (
          <ul>
            <li>A sign-in token that keeps you signed in. It's removed when you sign out.</li>
            <li>Your light or dark theme.</li>
            <li>A random ID that links your visits together. The Privacy page explains what is saved with it.</li>
            <li>The alerts you set up, the tournaments you follow and the email address you typed for them.</li>
            <li>Which popups you closed and whether the intro has played.</li>
            <li>Copies of recent games, deals and news so pages open faster.</li>
          </ul>
        )
      },
      {
        heading: 'Cookies from other sites',
        body: <p>Google can set its own cookies when you sign in with Google. Game pictures load from other sites, which can also set cookies if your browser allows it.</p>
      },
      {
        heading: 'Clearing it',
        body: <p>You can clear all of this by deleting the site data for PlayWise in your browser settings. That also signs you out. Alerts you already set up are stored on the server and will still be sent.</p>
      },
      { heading: 'Contact', body: contact }
    ]
  }
} satisfies Record<string, Policy>

export default function PolicyPage({ policy }: { policy: keyof typeof POLICIES }) {
  const { title, description, intro, sections } = POLICIES[policy]

  return (
    <>
      <Seo title={`${title} | PlayWise`} description={description} />

      <article className="policy">
        <h1>{title}</h1>
        <p className="policy-date">Last updated 22 December 2026</p>
        <p className="policy-intro">{intro}</p>
        {sections.map(({ heading, body }) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {body}
          </section>
        ))}
      </article>
    </>
  )
}
