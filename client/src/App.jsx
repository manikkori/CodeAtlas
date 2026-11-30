import { useEffect } from 'react';
import { useAuth } from '@clerk/react';
import { Route, Routes, useLocation } from 'react-router';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ServerWakeupBanner from './components/ServerWakeupBanner';
import { ToastProvider } from './components/ToastProvider';
import { setAuthTokenGetter } from './lib/api';
import AppPage from './pages/AppPage';
import EmbedProjectPage from './pages/EmbedProjectPage';
import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import ProjectPage from './pages/ProjectPage';
import SharedProjectPage from './pages/SharedProjectPage';
import SignInPage from './pages/SignInPage';
import SignUpPage from './pages/SignUpPage';

/**
 * Keeps the single axios client synchronized with Clerk's session token getter.
 */
function ApiAuthBridge() {
  const { getToken } = useAuth();
  setAuthTokenGetter(getToken);

  useEffect(() => {
    setAuthTokenGetter(getToken);
  }, [getToken]);

  return null;
}

export default function App() {
  const location = useLocation();
  const isEmbedRoute = location.pathname.startsWith('/embed/');

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#101213] text-zinc-100">
        <ApiAuthBridge />
        <ServerWakeupBanner />
        {!isEmbedRoute && <Navbar />}

        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/sign-in/*" element={<SignInPage />} />
          <Route path="/sign-up/*" element={<SignUpPage />} />
          <Route path="/s/:shareId" element={<SharedProjectPage />} />
          <Route path="/embed/:shareId" element={<EmbedProjectPage />} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <AppPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/:id"
            element={
              <ProtectedRoute>
                <ProjectPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </ToastProvider>
  );
}
