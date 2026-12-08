import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { LockKeyhole, Mail, AlertCircle, CheckCircle2 } from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function LoginPage() {
  const { isConfigured, isAuthenticated, isAuthorizedAdmin, isAuthorizedStaff, signIn, resetPassword } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (isAuthenticated && isAuthorizedAdmin) {
    return <Navigate to="/admin" replace />;
  }
  if (isAuthenticated && isAuthorizedStaff) {
    return <Navigate to="/staff/dashboard" replace />;
  }
  if (isAuthenticated && !isAuthorizedAdmin) {
    return <Navigate to="/unauthorized" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (mode === 'login' && !password) {
      setError('Password is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn({ email: email.trim(), password });
      } else {
        await resetPassword(email.trim());
        setInfo('Password recovery email sent if an account exists for that address.');
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Authentication failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-midnight flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-charcoal border border-gold-border shadow-panel p-8">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-gold/80 bg-midnight mb-4 shadow-gold">
            <img src={emblemImg} alt="Bite & Bliss Gold Patisserie Emblem" className="w-full h-full object-cover scale-110" />
          </div>
          <h1 className="font-serif text-3xl font-semibold text-gold-light">Bite &amp; Bliss</h1>
          <p className="text-xs uppercase tracking-[0.2em] text-taupe mt-1">Admin &amp; Manager Atelier</p>
        </div>

        {!isConfigured && (
          <div role="alert" className="mb-6 rounded-lg bg-warning/10 border border-warning/40 p-4 text-xs text-ivory space-y-1">
            <p className="font-semibold text-warning">Supabase Connection Not Configured</p>
            <p className="text-cream">
              Copy <code className="text-gold-light">.env.example</code> to <code className="text-gold-light">.env</code>, add{' '}
              <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, and run{' '}
              <code>database_setup.sql</code> in Supabase SQL Editor.
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-lg bg-danger/10 border border-danger/50 p-3 text-sm text-ivory">
            <AlertCircle className="w-4 h-4 text-danger mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div role="status" className="mb-5 flex items-start gap-2.5 rounded-lg bg-success/10 border border-success/50 p-3 text-sm text-ivory">
            <CheckCircle2 className="w-4 h-4 text-success mt-0.5 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Email Address" htmlFor="login-email" required>
            <div className="relative">
              <Mail className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@biteandbliss.in"
                className="pl-10"
                disabled={!isConfigured || submitting}
              />
            </div>
          </FormField>

          {mode === 'login' && (
            <FormField label="Password" htmlFor="login-password" required>
              <div className="relative">
                <LockKeyhole className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10"
                  disabled={!isConfigured || submitting}
                />
              </div>
            </FormField>
          )}

          <Button type="submit" className="w-full" loading={submitting} disabled={!isConfigured}>
            {mode === 'login' ? 'Sign In to Admin Panel' : 'Send Recovery Link'}
          </Button>
        </form>

        <div className="mt-5 text-center space-y-2">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'forgot' : 'login');
              setError('');
              setInfo('');
            }}
            className="text-xs text-gold hover:text-gold-light underline-offset-4 hover:underline"
          >
            {mode === 'login' ? 'Forgot your password?' : 'Back to sign in'}
          </button>
          <p className="text-[11px] text-taupe pt-2 border-t border-gold-border/40 flex items-center justify-center gap-4">
            <Link to="/staff/login" className="hover:text-gold-light">
              Staff Portal Sign In →
            </Link>
            <Link to="/" className="hover:text-gold-light">
              Customer Storefront →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
