import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
      });
      if (error) toast.error(error.message);
      else setCheckEmail(true);
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
    }
    setBusy(false);
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-8 shadow-sm">
        <h1 className="font-serif text-3xl font-bold text-center mb-1">Nom Nom Mon</h1>
        <p className="text-center text-sm text-muted-foreground mb-6">
          Sign in to see your recipes on any device.
        </p>
        {checkEmail ? (
          <p className="text-sm text-center">
            Check <strong>{email}</strong> for a confirmation link, then come back and sign in.
            <button className="block mx-auto mt-4 text-primary underline" onClick={() => { setCheckEmail(false); setMode('signin'); }}>
              Back to sign in
            </button>
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input
              type="email" required autoComplete="email" placeholder="Email" aria-label="Email"
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              value={email} onChange={e => setEmail(e.target.value)}
            />
            <input
              type="password" required minLength={6} placeholder="Password" aria-label="Password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              value={password} onChange={e => setPassword(e.target.value)}
            />
            <button
              type="submit" disabled={busy}
              className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
            <button
              type="button" className="w-full text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
            >
              {mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
