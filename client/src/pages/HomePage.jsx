import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  GitBranch, Search, ArrowRight, Star, GitFork,
  Loader2, Trash2, ExternalLink, Zap, Brain, Network,
  FileCode, Clock
} from 'lucide-react';
import * as api from '../services/api';

export default function HomePage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [repositories, setRepositories] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    loadRepositories();
  }, []);

  async function loadRepositories() {
    try {
      const repos = await api.getRepositories();
      setRepositories(repos);
    } catch (err) {
      console.error('Failed to load repositories:', err);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError('');

    try {
      const result = await api.ingestRepository(url.trim());
      navigate(`/repo/${result.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(e, id) {
    e.stopPropagation();
    if (!confirm('Delete this repository and all its data?')) return;
    try {
      await api.deleteRepository(id);
      setRepositories((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error('Delete failed:', err);
    }
  }

  const statusColor = {
    ready: 'badge-success',
    error: 'badge-error',
    pending: 'badge-warning',
    ingesting: 'badge-processing',
    parsing: 'badge-processing',
    embedding: 'badge-processing',
  };

  return (
    <div className="min-h-[calc(100vh-8rem)]">
      {/* ─── Hero Section ──────────────────────────────── */}
      <section className="relative py-20 lg:py-32 overflow-hidden">
        {/* Background orbs */}
        <div className="absolute top-20 left-1/4 w-96 h-96 bg-primary-500/10 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-1/4 w-72 h-72 bg-accent-purple/10 rounded-full blur-3xl animate-float" style={{ animationDelay: '2s' }} />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-500/10 border border-primary-500/20 text-primary-400 text-sm font-medium mb-8">
              <Zap className="w-4 h-4" />
              AI-Powered Code Intelligence
            </span>
          </motion.div>

          {/* Title */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white mb-6"
          >
            Understand Any Repository
            <span className="block gradient-text mt-2">In Minutes, Not Hours</span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="text-lg sm:text-xl text-surface-400 max-w-2xl mx-auto mb-12 text-balance"
          >
            Paste a GitHub URL and let AI analyze the architecture, dependencies, and code patterns. Ask questions, explore insights, and generate documentation.
          </motion.p>

          {/* Input Form */}
          <motion.form
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            onSubmit={handleSubmit}
            className="max-w-2xl mx-auto"
          >
            <div className="glass-card p-2 flex items-center gap-2 glow-primary">
              <div className="flex items-center gap-3 pl-4 flex-1 min-w-0">
                <GitBranch className="w-5 h-5 text-surface-500 shrink-0" />
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full bg-transparent text-white placeholder-surface-500 outline-none text-base py-3"
                  disabled={loading}
                  id="repo-url-input"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="btn-primary flex items-center gap-2 shrink-0"
                id="analyze-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Analyze
                  </>
                )}
              </button>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-3 text-sm text-rose-400"
              >
                {error}
              </motion.p>
            )}
          </motion.form>

          {/* Feature highlights */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-16 max-w-3xl mx-auto"
          >
            {[
              { icon: Brain, label: 'AI-Powered Q&A', desc: 'Ask questions about any codebase' },
              { icon: Network, label: 'Architecture Analysis', desc: 'Understand system design instantly' },
              { icon: FileCode, label: 'Smart Documentation', desc: 'Auto-generate docs & guides' },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="glass-card p-5 text-center group hover:bg-white/10 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-primary-500/10 flex items-center justify-center mx-auto mb-3 group-hover:bg-primary-500/20 transition-colors">
                  <Icon className="w-5 h-5 text-primary-400" />
                </div>
                <p className="font-semibold text-white text-sm">{label}</p>
                <p className="text-xs text-surface-500 mt-1">{desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ─── Recent Repositories ───────────────────────── */}
      {repositories.length > 0 && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
            <Clock className="w-5 h-5 text-surface-500" />
            Recent Repositories
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {repositories.map((repo, i) => (
              <motion.div
                key={repo.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => navigate(`/repo/${repo.id}`)}
                className="glass-card-hover p-5 cursor-pointer group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-white truncate group-hover:text-primary-400 transition-colors">
                      {repo.owner}/{repo.name}
                    </h3>
                    {repo.description && (
                      <p className="text-sm text-surface-400 mt-1 line-clamp-2">{repo.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <span className={statusColor[repo.status] || 'badge-info'}>
                      {repo.status}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs text-surface-500">
                  {repo.stars > 0 && (
                    <span className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5" /> {repo.stars.toLocaleString()}
                    </span>
                  )}
                  {repo.forks > 0 && (
                    <span className="flex items-center gap-1">
                      <GitFork className="w-3.5 h-3.5" /> {repo.forks.toLocaleString()}
                    </span>
                  )}
                  {repo.file_count > 0 && (
                    <span className="flex items-center gap-1">
                      <FileCode className="w-3.5 h-3.5" /> {repo.file_count} files
                    </span>
                  )}
                  <span className="ml-auto flex items-center gap-1">
                    <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </div>

                {/* Progress bar for processing repos */}
                {['ingesting', 'parsing', 'embedding'].includes(repo.status) && repo.ingestion_progress && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-surface-500 mb-1">
                      <span>{repo.ingestion_progress.phase}</span>
                      <span>{repo.ingestion_progress.current}/{repo.ingestion_progress.total}</span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary-500 to-accent-cyan rounded-full transition-all duration-500"
                        style={{
                          width: `${repo.ingestion_progress.total > 0 ? (repo.ingestion_progress.current / repo.ingestion_progress.total) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-white/5">
                  <a
                    href={repo.github_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="btn-ghost text-xs flex items-center gap-1 text-surface-500 hover:text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> GitHub
                  </a>
                  <button
                    onClick={(e) => handleDelete(e, repo.id)}
                    className="btn-ghost text-xs flex items-center gap-1 text-surface-500 hover:text-rose-400 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
