import { Component, type ReactNode } from 'react'

interface Props {
  resetKey: string
  children: ReactNode
  onCrash: (error: Error) => void
}

interface State {
  hasError: boolean
}

declare global {
  interface Window {
    __FORCE_VIEWER_CRASH__?: boolean
  }
}

function ViewerCrashProbe(): null {
  if (typeof window !== 'undefined' && window.__FORCE_VIEWER_CRASH__) {
    throw new Error('Test amaçlı görüntüleyici çökmesi')
  }
  return null
}

/** Görüntüleyici render hatasında uygulamanın çökmesini önleyip Analiz görünümüne düşürür. */
export class ViewerErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidUpdate(prevProps: Props): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  componentDidCatch(error: Error): void {
    if (typeof window !== 'undefined') {
      window.__FORCE_VIEWER_CRASH__ = false
    }
    this.props.onCrash(error)
  }

  render(): ReactNode {
    if (this.state.hasError) return null
    return (
      <>
        <ViewerCrashProbe />
        {this.props.children}
      </>
    )
  }
}
