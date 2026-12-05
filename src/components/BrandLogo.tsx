import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export function BrandLogo({ size = 'md', showTagline = false, className = '' }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          className="fill-[#141417] dark:fill-[#1A1A1F] stroke-[#C6A87C]/60"
          strokeWidth="1.25"
        />
        <circle cx="20" cy="20" r="11.5" stroke="#C6A87C" strokeWidth="1.4" />
        <path
          d="M20 8.5L25.5 18M29.96 14.25L21 20M29.96 25.75L19 20M20 31.5L14.5 22M10.04 25.75L19 20M10.04 14.25L21 20"
          stroke="#E5D0AD"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="20" cy="20" r="3.4" fill="#C6A87C" />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`${textSize} font-serif font-semibold tracking-tight text-neutral-900 dark:text-[#F5F5F3] whitespace-nowrap`}
        >
          PhotoSelect <span className="text-[#B5925B] dark:text-[#C6A87C]">Pro</span>
        </span>
        {showTagline && (
          <span className="text-[11px] tracking-wide text-neutral-500 dark:text-neutral-400 mt-1 whitespace-nowrap">
            Professional Photography. Simplified Selection.
          </span>
        )}
      </div>
    </div>
  );
}

interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}

export function GoogleSignInButton({
  onClick,
  disabled = false,
  label = 'Sign in with Google',
  className = '',
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`gsi-material-button ${className}`}
    >
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span>{label}</span>
      </div>
    </button>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#0D0D0F] text-[#F5F5F3] p-6">
          <div className="max-w-md w-full border border-neutral-800 bg-[#141417] rounded-2xl p-8 space-y-4">
            <BrandLogo size="sm" />
            <h1 className="font-serif text-2xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              We ran into an unexpected error while loading your workspace. Refreshing will restore your session.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium rounded-lg bg-[#C6A87C] text-[#0D0D0F] hover:bg-[#D4B991] transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
