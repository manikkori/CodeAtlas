import { ClerkLoaded, ClerkLoading, SignUp } from '@clerk/react';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link } from 'react-router';

/**
 * Clerk sign-up page using path-based routing.
 */
export default function SignUpPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full"
      >
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to CodeAtlas
        </Link>

        <ClerkLoading>
          <div className="qdt-dark-card flex items-center justify-center gap-3 rounded-2xl p-8 text-sm text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-[#67E8F9]" />
            <span>Loading sign-up...</span>
          </div>
        </ClerkLoading>

        <ClerkLoaded>
          <div className="flex justify-center">
            <SignUp
              routing="path"
              path="/sign-up"
              signInUrl="/sign-in"
              fallbackRedirectUrl="/app"
            />
          </div>
        </ClerkLoaded>
      </motion.div>
    </main>
  );
}
