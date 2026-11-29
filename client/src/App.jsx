import { useEffect } from 'react';
import { useAuth } from '@clerk/react';
import { Route, Routes } from 'react-router';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ServerWakeupBanner from './components/ServerWakeupBanner';
import { setAuthTokenGetter } from './lib/api';
import AppPage from './pages/AppPage';
import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import ProjectPage from './pages/ProjectPage';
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
  return (
    <div className="min-h-screen bg-[#090A0F] text-zinc-100">
      <ApiAuthBridge />
      <ServerWakeupBanner />
      <Navbar />

      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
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
  );
}
