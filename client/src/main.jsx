import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import { dark } from '@clerk/ui/themes';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import './index.css';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const HAS_VALID_KEY =
  Boolean(PUBLISHABLE_KEY) && PUBLISHABLE_KEY !== 'pk_test_replace_me';

function MissingConfigScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#101213] px-4 text-zinc-100">
      <div className="qdt-dark-card w-full max-w-lg rounded-2xl p-6">
        <h1 className="text-lg font-semibold text-white">
          Clerk configuration required
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Set <code className="font-mono text-[#67E8F9]">VITE_CLERK_PUBLISHABLE_KEY</code>{' '}
          in <code className="font-mono text-zinc-200">client/.env</code> and
          restart the Vite dev server.
        </p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      {!HAS_VALID_KEY ? (
        <MissingConfigScreen />
      ) : (
        <ClerkProvider
          publishableKey={PUBLISHABLE_KEY}
          afterSignOutUrl="/"
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
          appearance={{
            theme: dark,
            variables: {
              colorPrimary: '#67E8F9',
              colorPrimaryForeground: '#101213',
              colorBackground: '#131618',
            },
          }}
        >
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ClerkProvider>
      )}
    </ErrorBoundary>
  </StrictMode>
);
