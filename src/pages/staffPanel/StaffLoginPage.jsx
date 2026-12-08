import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function StaffLoginPage() {
  const { isConfigured, isAuthenticated, isAuthorizedStaff, signIn, resetPassword } = useAuth();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname || '/staff/dashboard';

  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    document.title = 'Staff Operations Login — Bite & Bliss';
  }, []);

  if (isAuthenticated && isAuthorizedStaff) {
    return <Navigate to={fromPath.startsWith('/staff') ? fromPath : '/staff/dashboard'} replace />;
  }
  if (isAuthenticated && !isAuthorizedStaff) {
    return <Navigate to="/unauthorized" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^@]+@[^@]+\.[^@]+$/.test(cleanEmail)) {
      setError('Please enter a valid staff email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail, '/staff/login');
        setInfo('Password recovery email sent if a staff account exists for that address.');
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to send recovery email.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Password is required.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn({ email: cleanEmail, password });
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid staff credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-midnight flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-charcoal border border-gold-border shadow-panel p-8 space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-gold/80 bg-midnight mb-4 shadow-gold">
            <img src={emblemImg} alt="Bite & Bliss Gold Patisserie Emblem" className="w-full h-full object-cover scale-110" />
          </div>
          <h1 className="font-serif text-3xl font-semibold text-gold-light">Bite &amp; Bliss</h1>
          <p className="text-xs uppercase tracking-[0.2em] text-taupe mt-1">Staff Operations Portal</p>
        </div>

        {!isConfigured && (
          <div role="alert" className="rounded-lg bg-warning/10 border border-warning/40 p-3 text-xs text-ivory">
            Supabase authentication is not configured in `.env`.
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg bg-danger/10 border border-danger/50 p-3 text-sm text-ivory">
            <AlertCircle className="w-4 h-4 text-danger mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div role="status" className="flex items-start gap-2.5 rounded-lg bg-success/10 border border-success/50 p-3 text-sm text-ivory">
            <CheckCircle2 className="w-4 h-4 text-success mt-0.5 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Staff Email" htmlFor="staff-login-email" required>
            <div className="relative">
              <Mail className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
              <Input
                id="staff-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@biteandbliss.in"
                className="pl-10"
                disabled={!isConfigured || submitting}
              />
            </div>
          </FormField>

          {mode === 'login' && (
            <FormField label="Password" htmlFor="staff-login-password" required>
              <div className="relative">
                <LockKeyhole className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                <Input
                  id="staff-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-11"
                  disabled={!isConfigured || submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1.5 rounded text-taupe hover:text-gold-light"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>
          )}

          <Button type="submit" className="w-full" loading={submitting} disabled={!isConfigured}>
            {mode === 'login' ? 'Sign In to Staff Portal' : 'Send Recovery Link'}
          </Button>
        </form>

        <div className="text-center space-y-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'forgot' : 'login');
              setError('');
              setInfo('');
            }}
            className="text-gold hover:text-gold-light hover:underline"
          >
            {mode === 'login' ? 'Forgot your password?' : 'Back to staff sign in'}
          </button>
          <p className="text-taupe pt-2 border-t border-gold-border/50">
            Staff accounts are provisioned by your Bite &amp; Bliss Administrator.{' '}
            <Link to="/" className="text-cream hover:text-gold-light">
              Return to Storefront
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
