import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Shield,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Database,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../services/api';
import logoSvg from '../assets/trustvault-logo.svg';

function evaluatePasswordStrength(pwd) {
  const checks = [
    { label: 'At least 8 characters', ok: pwd.length >= 8 },
    { label: 'Contains a letter', ok: /[A-Za-z]/.test(pwd) },
    { label: 'Contains a number', ok: /[0-9]/.test(pwd) },
    { label: '12+ chars or symbol (recommended)', ok: pwd.length >= 12 || /[^A-Za-z0-9]/.test(pwd) },
  ];
  const score = checks.filter((c) => c.ok).length;
  return { checks, score };
}

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(name, email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-vault-grid flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="hidden lg:flex lg:col-span-6 glass-panel rounded-3xl p-8 flex-col justify-between border border-violet-500/20 relative overflow-hidden">
          <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
          <div className="relative">
            <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-900/80 border border-violet-500/25 mb-6">
              <img src={logoSvg} alt="TrustVault" className="w-7 h-7" />
              <span className="text-xs font-bold tracking-widest text-violet-200 uppercase">
                Private Vault Onboarding
              </span>
            </div>

            <h2 className="text-3xl font-bold text-white tracking-tight leading-tight">
              Your own encrypted vault in seconds.
            </h2>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">
              Upload confidential PDFs, images, and records with SHA-256 integrity checksums,
              granular permissions, and real-time revocation.
            </p>
          </div>

          <div className="relative space-y-3 mt-8">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-900/65 border border-slate-800/90">
              <div className="p-2 rounded-xl bg-violet-500/15 text-violet-300 shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Memory-Hard Argon2id Hashing</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Passwords are salted and hashed with Argon2id — never stored in plain text.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-900/65 border border-slate-800/90">
              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-300 shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">No Public URLs Ever Issued</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Every byte is streamed server-side with <code className="text-slate-300">no-store</code> headers.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-900/65 border border-slate-800/90">
              <div className="p-2 rounded-xl bg-sky-500/15 text-sky-300 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Active Device & Session Controls</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Monitor active sessions and sign out other devices anytime from your Profile.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center">
          <div className="w-full max-w-md glass-panel rounded-3xl p-8 border border-violet-500/25 shadow-2xl">
            <div className="flex flex-col items-center text-center mb-7">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-glow mb-4">
                <Shield className="w-7 h-7 text-white" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">Create Account</h1>
              <p className="text-sm text-slate-400 mt-1">
                Zero-trust document sharing & tamper-evident audit trails
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alice Johnson"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/40 transition"
                  />
                </div>
              </div>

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
                    placeholder="alice@company.com"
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
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars with letter & number"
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

                {password.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= step
                              ? strength.score <= 2
                                ? 'bg-amber-400'
                                : strength.score === 3
                                ? 'bg-sky-400'
                                : 'bg-emerald-400'
                              : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      {strength.checks.map((c) => (
                        <div
                          key={c.label}
                          className={`flex items-center gap-1 ${
                            c.ok ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{c.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Creating Vault...' : 'Create Account'}
              </button>
            </form>

            <p className="text-center text-xs text-slate-400 mt-6">
              Already registered?{' '}
              <Link to="/login" className="text-violet-400 hover:text-violet-300 font-medium">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
