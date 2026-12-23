import {Component, type ErrorInfo, type ReactNode} from 'react';

type Props = {children: ReactNode};
type State = {error: Error | null};

const wrap: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '12px',
  padding: '24px',
  background: '#f3f4f4',
  color: '#20242b',
  font: '400 15px/1.5 -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif',
  textAlign: 'center',
};

const title: React.CSSProperties = {margin: 0, fontSize: '20px', fontWeight: 600, letterSpacing: '-0.01em'};

const body: React.CSSProperties = {margin: 0, opacity: 0.7};

const button: React.CSSProperties = {
  marginTop: '8px',
  padding: '8px 18px',
  borderRadius: '999px',
  border: '1px solid rgba(32,36,43,0.18)',
  background: '#20242b',
  color: '#f3f4f4',
  font: 'inherit',
  fontWeight: 500,
  cursor: 'pointer',
};

export default class ErrorBoundary extends Component<Props, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: Error): State {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[error-boundary]', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div style={wrap} role="alert">
        <h1 style={title}>Something went wrong</h1>
        <p style={body}>The anatomy viewer hit an unexpected error.</p>
        <button type="button" style={button} onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
