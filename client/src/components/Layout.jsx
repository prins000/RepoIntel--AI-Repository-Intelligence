import { Outlet, Link, useLocation } from 'react-router-dom';
import { GitBranch, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Layout() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-surface-950 gradient-mesh">
      {/* ─── Header ──────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-surface-950/80 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-accent-purple flex items-center justify-center shadow-lg shadow-primary-500/25 group-hover:shadow-primary-500/40 transition-shadow duration-300">
                <GitBranch className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">
                  RepoIntel
                </h1>
                <p className="text-[10px] text-surface-500 -mt-1 font-medium tracking-wider uppercase">
                  AI Repository Intelligence
                </p>
              </div>
            </Link>

            {/* Nav */}
            <nav className="flex items-center gap-2">
              <Link to="/" className="btn-ghost text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                New Analysis
              </Link>
            </nav>
          </div>
        </div>
      </header>

      {/* ─── Main Content ────────────────────────────── */}
      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* ─── Footer ──────────────────────────────────── */}
      <footer className="mt-auto py-8 border-t border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm text-surface-600">
            Built with React, Node.js, PostgreSQL & Gemini AI — Repository Intelligence Platform
          </p>
        </div>
      </footer>
    </div>
  );
}
