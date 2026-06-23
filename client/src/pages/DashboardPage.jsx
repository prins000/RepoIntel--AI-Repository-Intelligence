import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Brain, Network, FileCode, BookOpen,
  Star, GitFork, Loader2, ArrowLeft, ExternalLink,
  ChevronRight, Send, Sparkles, Copy, Check, Download,
  AlertTriangle, TrendingUp, Zap, RefreshCw
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import * as api from '../services/api';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ask', label: 'Ask Repository', icon: Brain },
  { id: 'architecture', label: 'Architecture', icon: Network },
  { id: 'dependencies', label: 'Dependencies', icon: ChevronRight },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
];

const CHART_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#ec4899', '#3b82f6'];

export default function DashboardPage() {
  const { id } = useParams();
  const [repo, setRepo] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);

  useEffect(() => {
    loadRepo();
  }, [id]);

  // Poll for status while processing
  useEffect(() => {
    if (!repo || repo.status === 'ready' || repo.status === 'error') {
      setPolling(false);
      return;
    }

    setPolling(true);
    const interval = setInterval(async () => {
      try {
        const updated = await api.getRepository(id);
        setRepo(updated);
        if (updated.status === 'ready' || updated.status === 'error') {
          setPolling(false);
        }
      } catch (err) { /* ignore polling errors */ }
    }, 3000);

    return () => clearInterval(interval);
  }, [repo?.status, id]);

  async function loadRepo() {
    setLoading(true);
    try {
      const data = await api.getRepository(id);
      setRepo(data);
    } catch (err) {
      console.error('Failed to load repository:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    );
  }

  if (!repo) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h2 className="text-2xl font-bold text-white mb-4">Repository Not Found</h2>
        <Link to="/" className="btn-primary inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" /> Go Home
        </Link>
      </div>
    );
  }

  const progress = repo.ingestion_progress || {};
  const isProcessing = ['pending', 'ingesting', 'parsing', 'embedding'].includes(repo.status);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* ─── Repo Header ──────────────────────────────── */}
      <div className="mb-8">
        <Link to="/" className="btn-ghost text-sm mb-4 inline-flex items-center gap-1 text-surface-500">
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-4">
          <div className="flex-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              {repo.owner}/<span className="gradient-text">{repo.name}</span>
            </h1>
            {repo.description && (
              <p className="text-surface-400 mt-1">{repo.description}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-sm text-surface-400">
              <Star className="w-4 h-4 text-amber-400" /> {(repo.stars || 0).toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-sm text-surface-400">
              <GitFork className="w-4 h-4" /> {(repo.forks || 0).toLocaleString()}
            </span>
            <a
              href={repo.github_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary text-sm flex items-center gap-2"
            >
              <ExternalLink className="w-4 h-4" /> GitHub
            </a>
          </div>
        </div>

        {/* Processing Status */}
        {isProcessing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="glass-card p-4 mb-4"
          >
            <div className="flex items-center gap-3 mb-2">
              <Loader2 className="w-5 h-5 text-primary-400 animate-spin" />
              <span className="font-medium text-white capitalize">{progress.phase || repo.status}...</span>
              {progress.total > 0 && (
                <span className="text-sm text-surface-400">
                  {progress.current} / {progress.total}
                </span>
              )}
            </div>
            <div className="w-full h-2 bg-surface-800 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-primary-500 to-accent-cyan rounded-full"
                initial={{ width: '0%' }}
                animate={{
                  width: progress.total > 0
                    ? `${(progress.current / progress.total) * 100}%`
                    : '30%'
                }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </motion.div>
        )}

        {repo.status === 'error' && (
          <div className="glass-card p-4 border-rose-500/30 bg-rose-500/5 mb-4">
            <p className="text-rose-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Ingestion failed: {progress.error || 'Unknown error'}
            </p>
          </div>
        )}
      </div>

      {/* ─── Tabs ─────────────────────────────────────── */}
      <div className="flex gap-1 mb-8 overflow-x-auto scrollbar-hide border-b border-white/5 pb-px">
        {TABS.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            onClick={() => setActiveTab(tabId)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-all duration-200 ${
              activeTab === tabId ? 'tab-active' : 'tab-inactive'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ─── Tab Content ──────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'overview' && <OverviewTab repo={repo} repoId={id} />}
          {activeTab === 'ask' && <AskTab repoId={id} />}
          {activeTab === 'architecture' && <ArchitectureTab repoId={id} />}
          {activeTab === 'dependencies' && <DependenciesTab repoId={id} />}
          {activeTab === 'docs' && <DocsTab repoId={id} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   OVERVIEW TAB
   ═══════════════════════════════════════════════════ */
function OverviewTab({ repo, repoId }) {
  const [stats, setStats] = useState(null);
  const [techs, setTechs] = useState(null);

  useEffect(() => {
    if (repo.status !== 'ready') return;
    api.getRepositoryStats(repoId).then(setStats).catch(console.error);
    api.getTechnologies(repoId).then(setTechs).catch(console.error);
  }, [repoId, repo.status]);

  const repoStats = repo.stats || {};
  const languages = repo.languages || {};
  const langData = Object.entries(languages)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8)
    .map(([name, bytes]) => ({ name, value: bytes }));

  const totalBytes = langData.reduce((sum, l) => sum + l.value, 0);

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Files', value: repoStats.totalFiles || repo.file_count || 0, icon: FileCode, color: 'text-blue-400' },
          { label: 'Functions', value: repoStats.totalFunctions || 0, icon: Zap, color: 'text-emerald-400' },
          { label: 'Classes', value: repoStats.totalClasses || 0, icon: Network, color: 'text-purple-400' },
          { label: 'Chunks', value: repoStats.totalChunks || 0, icon: Brain, color: 'text-cyan-400' },
        ].map(({ label, value, icon: Icon, color }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-card p-5"
          >
            <div className="flex items-center justify-between mb-2">
              <Icon className={`w-5 h-5 ${color}`} />
              <TrendingUp className="w-4 h-4 text-surface-600" />
            </div>
            <p className="text-2xl font-bold text-white">{value.toLocaleString()}</p>
            <p className="text-sm text-surface-500">{label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Language Distribution */}
        {langData.length > 0 && (
          <div className="glass-card p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Language Distribution</h3>
            <div className="flex items-center gap-6">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie data={langData} dataKey="value" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2}>
                    {langData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {langData.map((lang, i) => (
                  <div key={lang.name} className="flex items-center gap-2 text-sm">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="text-surface-300 flex-1">{lang.name}</span>
                    <span className="text-surface-500">{((lang.value / totalBytes) * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Detected Technologies */}
        {techs && (
          <div className="glass-card p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Technology Stack</h3>
            <div className="space-y-3">
              {Object.entries(techs.stack || {}).map(([category, items]) => (
                <div key={category}>
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1.5">{category}</p>
                  <div className="flex flex-wrap gap-2">
                    {items.map((tech) => (
                      <span key={tech.name} className="badge-info">{tech.name}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Largest Files & Most Imported */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {stats.largestFiles?.length > 0 && (
            <div className="glass-card p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Largest Files</h3>
              <div className="space-y-2">
                {stats.largestFiles.slice(0, 8).map((file) => (
                  <div key={file.path} className="flex items-center gap-3 text-sm py-1.5 border-b border-white/5 last:border-0">
                    <FileCode className="w-4 h-4 text-surface-500 shrink-0" />
                    <span className="text-surface-300 truncate flex-1 font-mono text-xs">{file.path}</span>
                    <span className="text-surface-500 shrink-0">{(file.size_bytes / 1024).toFixed(1)} KB</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.languageDistribution?.length > 0 && (
            <div className="glass-card p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Files by Language</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stats.languageDistribution.slice(0, 8)}>
                  <XAxis dataKey="language" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {stats.languageDistribution.slice(0, 8).map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   ASK TAB (Chat Interface)
   ═══════════════════════════════════════════════════ */
function AskTab({ repoId }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const chatEndRef = useRef(null);

  useEffect(() => {
    api.getSuggestedQuestions(repoId).then(setSuggestions).catch(() => {});
    api.getQuestionHistory(repoId).then((history) => {
      const msgs = history.reverse().flatMap((h) => [
        { role: 'user', content: h.question },
        { role: 'assistant', content: h.answer, chunks: h.context_chunks },
      ]);
      setMessages(msgs);
    }).catch(() => {});
  }, [repoId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleAsk(q) {
    const questionText = q || question.trim();
    if (!questionText) return;

    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', content: questionText }]);
    setLoading(true);

    try {
      const result = await api.askQuestion(repoId, questionText);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: result.answer,
        chunks: result.chunks,
      }]);
    } catch (err) {
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: `Error: ${err.message}`,
        error: true,
      }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="glass-card flex flex-col" style={{ height: 'calc(100vh - 20rem)' }}>
      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.length === 0 && (
          <div className="text-center py-12">
            <Brain className="w-12 h-12 text-surface-600 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">Ask about this repository</h3>
            <p className="text-surface-500 mb-6 max-w-md mx-auto">
              Ask any question about the codebase and get AI-powered answers with file references.
            </p>

            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 justify-center max-w-2xl mx-auto">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => handleAsk(s)}
                    className="text-left text-sm px-3 py-2 rounded-lg bg-surface-800/50 border border-surface-700 text-surface-300 hover:text-white hover:border-primary-500/50 hover:bg-primary-500/5 transition-all"
                  >
                    <Sparkles className="w-3 h-3 inline mr-1.5 text-primary-400" />
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((msg, i) => (
          <ChatMessage key={i} message={msg} />
        ))}

        {loading && (
          <div className="flex items-center gap-3 text-surface-400">
            <div className="flex gap-1">
              <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span className="text-sm">Analyzing repository...</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-white/5">
        <form
          onSubmit={(e) => { e.preventDefault(); handleAsk(); }}
          className="flex items-center gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about the codebase..."
            className="input-primary flex-1"
            disabled={loading}
            id="chat-input"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="btn-primary p-3"
            id="chat-submit"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}

function ChatMessage({ message }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  function copyContent() {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 ${isUser ? 'justify-end' : ''}`}
    >
      {!isUser && (
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-accent-purple flex items-center justify-center shrink-0">
          <Brain className="w-4 h-4 text-white" />
        </div>
      )}

      <div className={`max-w-[80%] ${isUser
        ? 'bg-primary-600/20 border border-primary-500/20 rounded-2xl rounded-tr-md px-4 py-3'
        : 'flex-1'
      }`}>
        {isUser ? (
          <p className="text-white">{message.content}</p>
        ) : (
          <div className="space-y-2">
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ node, inline, className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || '');
                    return !inline && match ? (
                      <SyntaxHighlighter
                        style={oneDark}
                        language={match[1]}
                        PreTag="div"
                        customStyle={{ borderRadius: 12, fontSize: 13, margin: '8px 0' }}
                        {...props}
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code className="px-1.5 py-0.5 rounded bg-surface-800 text-primary-300 text-xs font-mono" {...props}>
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            </div>

            {/* File references */}
            {message.chunks?.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/5">
                <p className="text-xs text-surface-500 mb-2">Referenced files:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[...new Set(message.chunks.map((c) => c.filePath))].map((path) => (
                    <span key={path} className="text-xs px-2 py-1 rounded-md bg-surface-800/50 text-surface-400 font-mono">
                      {path}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Copy button */}
            <button onClick={copyContent} className="btn-ghost text-xs flex items-center gap-1 text-surface-600 hover:text-surface-300 mt-1">
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
      </div>

      {isUser && (
        <div className="w-8 h-8 rounded-lg bg-surface-700 flex items-center justify-center shrink-0">
          <span className="text-sm font-bold text-white">Y</span>
        </div>
      )}
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════
   ARCHITECTURE TAB
   ═══════════════════════════════════════════════════ */
function ArchitectureTab({ repoId }) {
  const [arch, setArch] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getArchitecture(repoId).then(setArch).catch(console.error).finally(() => setLoading(false));
  }, [repoId]);

  if (loading) return <LoadingSkeleton count={4} />;

  if (!arch) return <EmptyState message="Architecture analysis not available yet." />;

  return (
    <div className="space-y-6">
      {/* Layers */}
      {arch.layers?.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-white mb-4">Architecture Layers</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {arch.layers.map((layer, i) => (
              <motion.div
                key={layer.name}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="glass-card p-5"
              >
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-semibold text-white">{layer.name}</h4>
                  <span className="badge-info">{layer.fileCount} files</span>
                </div>
                <div className="flex flex-wrap gap-1 mb-3">
                  {layer.languages?.map((lang) => (
                    <span key={lang} className="text-xs px-2 py-0.5 rounded bg-surface-800 text-surface-400">{lang}</span>
                  ))}
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-hide">
                  {layer.files?.slice(0, 6).map((file) => (
                    <p key={file} className="text-xs text-surface-500 font-mono truncate">{file}</p>
                  ))}
                  {layer.files?.length > 6 && (
                    <p className="text-xs text-surface-600">+{layer.files.length - 6} more</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Patterns */}
      {arch.patterns?.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-3">Detected Patterns</h3>
          <div className="flex flex-wrap gap-2">
            {arch.patterns.map((p) => (
              <span key={p} className="badge-success">{p}</span>
            ))}
          </div>
        </div>
      )}

      {/* AI Summary */}
      {arch.summary && (
        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-400" />
            AI Architecture Summary
          </h3>
          <div className="prose prose-invert prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{arch.summary}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   DEPENDENCIES TAB
   ═══════════════════════════════════════════════════ */
function DependenciesTab({ repoId }) {
  const [deps, setDeps] = useState(null);
  const [loading, setLoading] = useState(true);
  const [impactFile, setImpactFile] = useState('');
  const [impact, setImpact] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.getDependencies(repoId).then(setDeps).catch(console.error).finally(() => setLoading(false));
  }, [repoId]);

  async function analyzeImpact(file) {
    setImpactFile(file);
    setImpactLoading(true);
    try {
      const result = await api.getFileImpact(repoId, file);
      setImpact(result);
    } catch (err) {
      console.error(err);
    } finally {
      setImpactLoading(false);
    }
  }

  if (loading) return <LoadingSkeleton count={4} />;
  if (!deps) return <EmptyState message="Dependency analysis not available yet." />;

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Files', value: deps.stats.totalNodes },
          { label: 'Dependencies', value: deps.stats.totalEdges },
          { label: 'Circular Deps', value: deps.stats.circularDeps },
          { label: 'Critical Files', value: deps.stats.mostCritical?.length || 0 },
        ].map(({ label, value }) => (
          <div key={label} className="glass-card p-4 text-center">
            <p className="text-2xl font-bold text-white">{value}</p>
            <p className="text-sm text-surface-500">{label}</p>
          </div>
        ))}
      </div>

      {/* Critical Files */}
      {deps.stats.mostCritical?.length > 0 && (
        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-4">Most Critical Files</h3>
          <p className="text-sm text-surface-400 mb-4">Files with the highest dependency scores. Click to analyze impact.</p>
          <div className="space-y-2">
            {deps.stats.mostCritical.map((file, i) => (
              <button
                key={file.path}
                onClick={() => analyzeImpact(file.path)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all ${
                  impactFile === file.path ? 'bg-primary-500/10 border border-primary-500/30' : 'hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-surface-800 flex items-center justify-center text-sm font-bold text-surface-400">
                  {i + 1}
                </span>
                <span className="flex-1 font-mono text-sm text-surface-300 truncate">{file.path}</span>
                <span className="badge-warning">Score: {file.score}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Impact Analysis Result */}
      {impact && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
            <AlertTriangle className={`w-5 h-5 ${
              impact.riskLevel === 'high' ? 'text-rose-400' : impact.riskLevel === 'medium' ? 'text-amber-400' : 'text-emerald-400'
            }`} />
            Impact Analysis: {impact.file.split('/').pop()}
          </h3>
          <p className="text-sm text-surface-400 mb-4 font-mono">{impact.file}</p>

          <div className="grid grid-cols-3 gap-4 mb-4">
            <div className="text-center p-3 rounded-xl bg-surface-800/50">
              <p className="text-xl font-bold text-white">{impact.directDependents.length}</p>
              <p className="text-xs text-surface-500">Direct Dependents</p>
            </div>
            <div className="text-center p-3 rounded-xl bg-surface-800/50">
              <p className="text-xl font-bold text-white">{impact.transitiveDependents.length}</p>
              <p className="text-xs text-surface-500">Transitive Impact</p>
            </div>
            <div className="text-center p-3 rounded-xl bg-surface-800/50">
              <p className={`text-xl font-bold ${
                impact.riskLevel === 'high' ? 'text-rose-400' : impact.riskLevel === 'medium' ? 'text-amber-400' : 'text-emerald-400'
              }`}>
                {impact.riskLevel.toUpperCase()}
              </p>
              <p className="text-xs text-surface-500">Risk Level</p>
            </div>
          </div>

          {impact.directDependents.length > 0 && (
            <div>
              <p className="text-sm font-medium text-surface-400 mb-2">Files that would break:</p>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {impact.directDependents.map((dep) => (
                  <p key={dep} className="text-xs font-mono text-surface-500 py-1 border-b border-white/5">{dep}</p>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* Circular Dependencies */}
      {deps.circles?.length > 0 && (
        <div className="glass-card p-6 border-amber-500/20 bg-amber-500/5">
          <h3 className="text-lg font-semibold text-amber-400 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            Circular Dependencies ({deps.circles.length})
          </h3>
          <div className="space-y-2">
            {deps.circles.slice(0, 5).map((cycle, i) => (
              <div key={i} className="flex items-center gap-2 flex-wrap text-xs font-mono text-surface-400">
                {cycle.map((node, j) => (
                  <span key={j} className="flex items-center gap-1">
                    {j > 0 && <ChevronRight className="w-3 h-3 text-amber-500" />}
                    <span className="px-2 py-0.5 rounded bg-surface-800">{node.split('/').pop()}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   DOCUMENTATION TAB
   ═══════════════════════════════════════════════════ */
function DocsTab({ repoId }) {
  const [docs, setDocs] = useState({});
  const [activeDoc, setActiveDoc] = useState('readme');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const docTypes = [
    { id: 'readme', label: 'README', icon: BookOpen },
    { id: 'architecture', label: 'Architecture Doc', icon: Network },
    { id: 'onboarding', label: 'Onboarding Guide', icon: Sparkles },
    { id: 'api', label: 'API Overview', icon: Zap },
  ];

  async function generateDoc(type) {
    if (docs[type]) {
      setActiveDoc(type);
      return;
    }
    setActiveDoc(type);
    setLoading(true);
    try {
      const result = await api.generateDocumentation(repoId, type);
      setDocs((prev) => ({ ...prev, [type]: result }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function copyDoc() {
    if (docs[activeDoc]?.content) {
      navigator.clipboard.writeText(docs[activeDoc].content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function downloadDoc() {
    if (!docs[activeDoc]?.content) return;
    const blob = new Blob([docs[activeDoc].content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDoc}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Doc Type Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {docTypes.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => generateDoc(id)}
            className={`glass-card p-4 text-center transition-all hover:bg-white/10 ${
              activeDoc === id ? 'border-primary-500/50 bg-primary-500/5' : ''
            }`}
          >
            <Icon className={`w-6 h-6 mx-auto mb-2 ${activeDoc === id ? 'text-primary-400' : 'text-surface-500'}`} />
            <p className={`text-sm font-medium ${activeDoc === id ? 'text-white' : 'text-surface-400'}`}>{label}</p>
          </button>
        ))}
      </div>

      {/* Document Content */}
      <div className="glass-card p-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="w-8 h-8 text-primary-500 animate-spin mb-4" />
            <p className="text-surface-400">Generating {activeDoc} documentation with AI...</p>
          </div>
        ) : docs[activeDoc] ? (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{docs[activeDoc].title}</h3>
              <div className="flex items-center gap-2">
                <button onClick={copyDoc} className="btn-ghost text-xs flex items-center gap-1">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
                <button onClick={downloadDoc} className="btn-ghost text-xs flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> Download .md
                </button>
              </div>
            </div>
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ node, inline, className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || '');
                    return !inline && match ? (
                      <SyntaxHighlighter
                        style={oneDark}
                        language={match[1]}
                        PreTag="div"
                        customStyle={{ borderRadius: 12, fontSize: 13 }}
                        {...props}
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code className="px-1.5 py-0.5 rounded bg-surface-800 text-primary-300 text-xs font-mono" {...props}>
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {docs[activeDoc].content}
              </ReactMarkdown>
            </div>
          </div>
        ) : (
          <div className="text-center py-16">
            <BookOpen className="w-12 h-12 text-surface-600 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">Generate Documentation</h3>
            <p className="text-surface-500 mb-6">Click a document type above to generate AI-powered documentation.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   SHARED COMPONENTS
   ═══════════════════════════════════════════════════ */
function LoadingSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton h-24 w-full" />
      ))}
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div className="text-center py-16 glass-card">
      <FileCode className="w-12 h-12 text-surface-600 mx-auto mb-4" />
      <p className="text-surface-400">{message}</p>
    </div>
  );
}
