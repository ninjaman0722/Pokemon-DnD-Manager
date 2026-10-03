import React from 'react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error logged to telemetry:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[50dvh] flex items-center justify-center p-6 bg-transparent">
          <Card variant="glass" className="max-w-md w-full text-center border border-[var(--color-danger)]/30 p-8 shadow-2xl relative overflow-hidden flex flex-col items-center gap-4" elevation={1}>
            <div className="w-14 h-14 rounded-full bg-[var(--color-danger)]/30 border border-[var(--color-danger)]/50 flex items-center justify-center text-[var(--color-hp-low)] animate-pulse">
              <AlertTriangle size={28} />
            </div>
            
            <Typography variant="h3" color="danger" className="font-extrabold uppercase tracking-wide">
              Sub-Feature Crash
            </Typography>
            
            <Typography variant="body" color="subtle" className="text-sm">
              A critical boundary caught an unhandled exception. This feature has been isolated to prevent global crash.
            </Typography>

            <pre className="text-left bg-black/40 border border-[var(--border-subtle)] p-3 rounded-lg text-xs overflow-auto max-h-36 w-full font-mono text-[var(--color-danger)]">
              {this.state.error?.toString() || 'Unknown Error'}
            </pre>

            <div className="flex gap-3 w-full mt-2">
              <Button 
                variant="ghost" 
                onClick={() => this.setState({ hasError: false, error: null })} 
                className="flex-1 py-2 text-xs border border-[var(--border-subtle)]"
              >
                Try Again
              </Button>
              <Button 
                variant="outline" 
                onClick={() => window.location.reload()} 
                className="flex-1 py-2 text-xs hover:border-[var(--color-danger)]/50"
              >
                Reload Page
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
export default ErrorBoundary;
