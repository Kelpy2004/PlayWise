import { Component, type ErrorInfo, type ReactNode } from 'react'

import { Sentry } from '../lib/sentry'
import { reportClientError } from '../lib/telemetry'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  hasError: boolean
}

export default class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  override state: AppErrorBoundaryState = { hasError: false }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ hasError: true })
    Sentry.captureException(error, {
      extra: {
        componentStack: errorInfo.componentStack
      }
    })
    void reportClientError(error, { componentStack: errorInfo.componentStack })
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section className="pw min-h-screen px-6 py-20 text-center">
          <h1 className="mb-3 text-2xl font-bold">Something went wrong on this page.</h1>
          <p>The error was reported automatically. Refresh the page to try again.</p>
        </section>
      )
    }

    return this.props.children
  }
}
