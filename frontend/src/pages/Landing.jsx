import { Link } from 'react-router-dom';
import {
  Shield,
  ShieldCheck,
  Lock,
  Clock,
  FileCheck2,
  ScrollText,
  ArrowRight,
  KeyRound,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import logoSvg from '../assets/trustvault-logo.svg';

const guarantees = [
  {
    code: 'G1',
    icon: Lock,
    title: 'Zero Unauthorised Access',
    desc: 'Every file is private by default. Every metadata, view, and download request checks live PostgreSQL ownership or active shares on the server.',
  },
  {
    code: 'G2',
    icon: Clock,
    title: 'Immediate & Expiring Revocation',
    desc: 'Row-locked FOR UPDATE revocation and optional time-limited shares shut off every view and download path the instant access ends.',
  },
  {
    code: 'G3 / G4',
    icon: UserCheck,
    title: 'Owner-Only Granular Permissions',
    desc: 'VIEW-only recipients are blocked from downloading at the API layer, and only owners can share, revoke, or delete their documents.',
  },
  {
    code: 'G5',
    icon: ScrollText,
    title: 'Tamper-Evident SHA-256 Audit Chain',
    desc: 'PostgreSQL triggers block updates/deletes while every security event is cryptographically chained and verifiable from genesis to head.',
  },
];

export default function Landing() {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-vault-grid flex flex-col">
      <header className="sticky top-0 z-30 glass-panel border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-glow">
              <img src={logoSvg} alt="TrustVault" className="w-6 h-6" />
            </div>
            <div>
              <div className="font-bold tracking-wider text-white text-sm">TRUSTVAULT</div>
              <div className="text-[11px] text-violet-300/80 font-medium">Zero-Trust Document Vault</div>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            {!loading && user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-glow transition"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 text-xs font-medium transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-glow transition"
                >
                  <span>Create Account</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-14">
        <section className="glass-panel rounded-3xl p-8 sm:p-12 border border-violet-500/25 relative overflow-hidden">
          <div className="absolute -top-28 -right-24 w-80 h-80 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>Server-Enforced Authorisation • Argon2id • SHA-256 Hash Chain</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight">
              Share confidential documents where{' '}
              <span className="bg-gradient-to-r from-violet-400 to-sky-400 bg-clip-text text-transparent">
                revoke means revoked
              </span>
              .
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              TrustVault keeps every uploaded file private by default, verifies permissions against
              PostgreSQL on every single request, and logs every access into an append-only
              cryptographic audit trail.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {!loading && user ? (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition"
                >
                  <span>Go to Your Vault ({user.name})</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition"
                  >
                    <span>Get Started Free</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 text-sm font-medium transition"
                  >
                    <KeyRound className="w-4 h-4 text-violet-400" />
                    <span>Sign In (Owner / Admin)</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Verified Security Guarantees</h2>
              <p className="text-xs text-slate-400 mt-1">
                Zero client-side trust — enforced at the Express & PostgreSQL layer
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-violet-300">
              <FileCheck2 className="w-4 h-4" />
              <span>Private Blob Storage + CSRF</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {guarantees.map(({ code, icon: Icon, title, desc }) => (
              <div key={code} className="glass-card rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-slate-900/90 text-violet-300 border border-violet-500/25">
                    {code}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white">{title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <Shield className="w-3.5 h-3.5 text-violet-400" />
            TrustVault — Zero-Trust Document Sharing
          </span>
          <span>HTTP-Only Sessions • Argon2id • Append-Only SHA-256 Audit Logs</span>
        </div>
      </footer>
    </div>
  );
}
