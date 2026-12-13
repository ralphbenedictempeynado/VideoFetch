import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LoaderCircle, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import Alert from '../components/ui/Alert.jsx';
import MyFiles from '../components/account/MyFiles.jsx';
import { connectTikTok, disconnectTikTok } from '../services/auth.js';
import { toApiError } from '../services/api.js';

const inputClass =
  'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900';
const primaryBtn =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60';

function AuthForm() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await signIn(mode, email, password);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
      <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium dark:bg-slate-800">
        {['login', 'register'].map((m) => (
          <button key={m} type="button" onClick={() => { setMode(m); setError(''); }}
            className={`rounded-md py-2 transition ${mode === m ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500'}`}>
            {m === 'login' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">Email</label>
        <input id="email" type="email" autoComplete="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">Password</label>
        <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
        {mode === 'register' && <p className="text-xs text-slate-500">At least 8 characters.</p>}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
        {mode === 'login' ? 'Sign in' : 'Create account'}
      </button>
    </form>
  );
}

function TikTokLink() {
  const { tiktok, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const { authorizeUrl } = await connectTikTok();
      window.location.assign(authorizeUrl);
    } catch (err) {
      setError(toApiError(err).message);
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError('');
    try {
      await disconnectTikTok();
      await refresh();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60">
      <h2 className="font-semibold">TikTok account</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Link your TikTok account through TikTok Login Kit to see full details, including duration, for videos you posted.
        VideoFetch only requests read access to your basic profile and video list.
      </p>
      {!tiktok?.configured ? (
        <Alert>TikTok linking is not configured on this server yet.</Alert>
      ) : tiktok.linked ? (
        <button type="button" onClick={disconnect} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800">
          Disconnect TikTok
        </button>
      ) : (
        <button type="button" onClick={connect} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
          {busy && <LoaderCircle className="h-4 w-4 animate-spin" />} Connect TikTok
        </button>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

export default function AccountPage() {
  const { user, tiktok, loading, signOut } = useAuth();
  const [params] = useSearchParams();
  const tiktokResult = params.get('tiktok');

  return (
    <section className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Account</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">An account is optional. It lets you link TikTok and manage your own uploads.</p>
      <div className="mt-8 space-y-4">
        {tiktokResult === 'connected' && <Alert>TikTok account connected.</Alert>}
        {tiktokResult === 'error' && <Alert tone="error">TikTok could not be connected. Please try again.</Alert>}
        {loading ? (
          <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-slate-400" />
        ) : user ? (
          <>
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60">
              <div>
                <p className="text-xs text-slate-500">Signed in as</p>
                <p className="font-medium">{user.email}</p>
              </div>
              <button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
            <TikTokLink />
            <MyFiles tiktokLinked={Boolean(tiktok?.linked)} />
          </>
        ) : (
          <AuthForm />
        )}
      </div>
    </section>
  );
}
