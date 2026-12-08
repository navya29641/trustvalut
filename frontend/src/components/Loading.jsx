import { ShieldCheck } from 'lucide-react';

export default function Loading({ message = 'Loading...', fullScreen = false }) {
  return (
    <div
      className={`${
        fullScreen ? 'min-h-screen' : 'py-20'
      } flex flex-col items-center justify-center gap-3 text-slate-300`}
    >
      <div className="h-12 w-12 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center animate-pulse">
        <ShieldCheck className="w-6 h-6 text-violet-400" />
      </div>
      <p className="text-sm tracking-wide text-slate-400">{message}</p>
    </div>
  );
}
