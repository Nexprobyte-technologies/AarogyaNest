import { Sparkles, ShieldCheck, HeartPulse, Layers } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { ThemeToggle } from '../components/ui.jsx';
import { useTheme } from '../lib/theme.js';

const POINTS = [
  { icon: <HeartPulse size={16} />, label: 'MedAlpha • Clean Care • Physio Care' },
  { icon: <Layers size={16} />, label: 'Vendors, staff & live allocation' },
  { icon: <ShieldCheck size={16} />, label: 'Subscriptions & payment privacy' },
  { icon: <Sparkles size={16} />, label: 'Voice services in 6 languages' },
];

export default function Login() {
  const { login } = useAuth();
  const { theme, toggle } = useTheme();
  const [identifier, setIdentifier] = useState('admin@aarogyanest.in');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(err?.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-hero">
        <div className="brand">
          <span className="brand-logo">
            <HeartPulse size={21} />
          </span>
          <span>
            AarogyaNest
            <small>Admin Console</small>
          </span>
        </div>
        <div className="hero-copy">
          <h1>
            One nest to run <span>home care</span> across every village.
          </h1>
          <p>
            Manage MedAlpha healthcare, Clean Care and Physio Care bookings, approve vendors, allocate staff, track subscriptions and
            review patient reports — all from one console connected to the AarogyaNest API.
          </p>
          <div className="hero-points">
            {POINTS.map((p) => (
              <div className="hero-point" key={p.label}>
                {p.icon}
                <span>{p.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="login-hero-foot">© {new Date().getFullYear()} AarogyaNest • Node.js + PostgreSQL backend</div>
      </div>

      <div className="login-panel">
        <div className="theme-fab">
          <ThemeToggle theme={theme} toggle={toggle} />
        </div>
        <form className="login-card" onSubmit={submit}>
          <h2>Admin sign in</h2>
          <p className="lead">Use your admin email and password to open the console.</p>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor="login-identifier">Email or phone</label>
            <input
              id="login-identifier"
              className="input"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@aarogyanest.in"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy} style={{ marginTop: 20 }}>
            {busy && <span className="spinner sm" />}
            {busy ? 'Signing in…' : 'Sign in to Admin'}
          </button>

          <div className="demo-box">
            <span>
              Demo admin: <code>admin@aarogyanest.in</code> / <code>123456</code>
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setIdentifier('admin@aarogyanest.in');
                setPassword('123456');
              }}
            >
              Fill demo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
