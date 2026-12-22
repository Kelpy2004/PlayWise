import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({
  children,
  adminOnly = false
}: {
  children: ReactNode
  adminOnly?: boolean
}) {
  const location = useLocation()
  const { isLoading, user } = useAuth()

  if (isLoading) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <p role="status">Checking your session...</p>
      </section>
    )
  }

  if (!user) {
    return <Navigate replace to="/login" state={{ from: `${location.pathname}${location.search}` }} />
  }

  if (adminOnly && user.role !== 'admin') {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="mb-3 text-2xl font-bold">This area is reserved for PlayWise admins.</h1>
        <p>Sign in with an account listed in ADMIN_EMAILS or one created with the admin setup code.</p>
      </section>
    )
  }

  return <>{children}</>
}
