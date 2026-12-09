import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Shield,
  Lock,
  Mail,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Clock,
  FileCheck2,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../services/api';
import logoSvg from '../assets/trustvault-logo.svg';

const securityPillars = [
  {
    icon: KeyRound,
    title: 'Argon2id + Server-Side Sessions',
    desc: 'HTTP-only cookies with HMAC-SHA256 tokens and session-bound CSRF checks.',
  },
  {
    icon: ShieldCheck,
    title: 'Zero-Cache Per-Request Auth',
    desc: 'Every view, download, and share verifies live ownership in PostgreSQL.',
  },
  {
    icon: Clock,
    title: 'Expiring & Instant Revocation',
    desc: 'Grant time-limited access or revoke permissions immediately with row locking.',
  },
  {
    icon: FileCheck2,
    title: 'Tamper-Evident SHA-256 Audit Chain',
    desc: 'Append-only cryptographic trail detects any modification or deletion.',
  },
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-vault-grid flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="hidden lg:flex lg:col-span-6 glass-panel rounded-3xl p-8 flex-col justify-between border border-violet-500/20 relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-64 h-64 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />
          <div className="relative">
            <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-900/80 border border-violet-500/25 mb-6">
              <img src={logoSvg} alt="TrustVault" className="w-7 h-7" />
              <span className="text-xs font-bold tracking-widest text-violet-200 uppercase">
                TrustVault Zero-Trust
              </span>
            </div>

            <h2 className="text-3xl font-bold text-white tracking-tight leading-tight">
              Confidential document sharing built with zero implicit trust.
            </h2>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">
              Every file stays private by default, streams strictly through authenticated endpoints,
              and logs every action to a SHA-256 hash chain.
            </p>
          </div>

          <div className="relative space-y-3 mt-8">
            {securityPillars.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-900/65 border border-slate-800/90"
              >
                <div className="p-2 rounded-xl bg-violet-500/15 text-violet-300 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">{title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center">
          <div className="w-full max-w-md glass-panel rounded-3xl p-8 border border-violet-500/25 shadow-2xl">
            <div className="flex flex-col items-center text-center mb-8">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-glow mb-4">
                <Shield className="w-7 h-7 text-white" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">TRUSTVAULT</h1>
              <p className="text-sm text-slate-400 mt-1">Sign in to your encrypted document vault</p>
            </div>

            {error && (
              <div className="mb-5 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/40 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/40 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="text-center text-xs text-slate-400 mt-6">
              Need an account?{' '}
              <Link to="/register" className="text-violet-400 hover:text-violet-300 font-medium">
                Create a TrustVault account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
