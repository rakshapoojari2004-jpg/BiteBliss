import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, Phone, User } from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { Button } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { resendSignupConfirmation } from '../../services/authService';
import { getErrorMessage } from '../../utils/formatters';
import { resolvePostLoginPath } from '../../utils/accessRoles';

export function CustomerAuthPage({ initialMode = 'login' }) {
  const {
    isConfigured,
    isAuthenticated,
    isActive,
    isAuthorizedAdmin,
    isAuthorizedStaff,
    signIn,
    signUp,
    resetPassword,
  } = useAuth();
  const { settings } = useStore();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname || '';

  const [mode, setMode] = useState(initialMode); // 'login' | 'register' | 'forgot'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showRegisterCta, setShowRegisterCta] = useState(false);
  const [showResendCta, setShowResendCta] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setInfo('');
    setShowRegisterCta(false);
    setShowResendCta(false);
    setShowRegisterCta(false);
    setShowResendCta(false);
  }, [initialMode]);

  useEffect(() => {
    const label = mode === 'register' ? 'Create Account' : mode === 'forgot' ? 'Reset Password' : 'Sign In';
    document.title = `${label} — ${settings?.store_name || 'Bite & Bliss'}`;
  }, [mode, settings?.store_name]);

  if (isAuthenticated) {
    const destination = resolvePostLoginPath({
      fromPath,
      isActive,
      isAuthorizedAdmin,
      isAuthorizedStaff,
    });
    return <Navigate to={destination} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setShowRegisterCta(false);
    setShowResendCta(false);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^@]+@[^@]+\.[^@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail, '/login');
        setInfo('Password recovery link sent if an account exists for this email.');
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to send recovery email.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Full name is required.');
        return;
      }
      if (phone.trim() && !/^[0-9+\-\s]{8,15}$/.test(phone.trim())) {
        setError('Please enter a valid phone number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!consent) {
        setError('Please accept the Terms & Conditions and Privacy Policy to register.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await signUp({
          email: cleanEmail,
          password,
          fullName: fullName.trim(),
          phone: phone.trim(),
        });
        if (Array.isArray(res.user?.identities) && res.user.identities.length === 0) {
          setError('An account with this email already exists. Sign in or reset your password.');
          setMode('login');
          return;
        }
        if (!res.session) {
          setInfo(
            `Account created for ${cleanEmail}! Please check your inbox for the verification link before signing in (or confirm the user in Supabase Dashboard → Authentication → Users).`
          );
          setMode('login');
        }
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to create account.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login
    setSubmitting(true);
    try {
      await signIn({ email: cleanEmail, password });
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid email or password.');
      const lower = msg.toLowerCase();
      if (lower.includes('email not confirmed')) {
        setError('Your email address has not been confirmed yet. Check your inbox or resend the verification email below.');
        setShowResendCta(true);
      } else if (lower.includes('invalid login credentials')) {
        setError(
          `Invalid email or password for ${cleanEmail}. If you have not registered this email yet, create a free account below.`
        );
        setShowRegisterCta(true);
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchToRegister = () => {
    setMode('register');
    setError('');
    setInfo('');
    setShowRegisterCta(false);
    if (!fullName && email.includes('@')) {
      setFullName(email.split('@')[0].replace(/[._-]+/g, ' ').trim());
    }
    if (password && !confirmPassword) {
      setConfirmPassword(password);
    }
  };

  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setResending(true);
    try {
      await resendSignupConfirmation(cleanEmail);
      setShowResendCta(false);
      setError('');
      setInfo(`Verification email sent to ${cleanEmail}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to resend confirmation email.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-charcoal border border-gold-border shadow-panel p-7 sm:p-9 space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-gold/80 bg-midnight mb-3 shadow-gold">
            <img src={settings?.logo_url || emblemImg} alt="Bite & Bliss emblem" className="w-full h-full object-cover scale-110" />
          </div>
          <h1 className="font-serif text-3xl font-semibold text-gold-light">
            {mode === 'register' ? 'Join Bite & Bliss' : mode === 'forgot' ? 'Reset Password' : 'Sign In to Bite & Bliss'}
          </h1>
          <p className="text-xs text-cream mt-1">
            {mode === 'register'
              ? 'Create your customer account to save addresses, wishlist, and track orders.'
              : mode === 'forgot'
              ? 'Enter your email to receive a password reset link.'
              : 'One login for Customers, Staff & Administrators — directs you based on your account.'}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-midnight border border-gold-border/70 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
              setShowRegisterCta(false);
              setShowResendCta(false);
            }}
            className={`py-2 rounded-md text-xs font-semibold transition-colors ${
              mode !== 'register' ? 'bg-gold text-midnight' : 'text-cream hover:text-gold-light'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={handleSwitchToRegister}
            className={`py-2 rounded-md text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-gold text-midnight' : 'text-cream hover:text-gold-light'
            }`}
          >
            Create Account
          </button>
        </div>

        {!isConfigured && (
          <div role="alert" className="rounded-lg bg-warning/10 border border-warning/40 p-3 text-xs text-ivory">
            Supabase authentication is not configured in `.env`.
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg bg-danger/10 border border-danger/50 p-3 text-sm text-ivory space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-danger mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            {showRegisterCta && mode === 'login' && (
              <button
                type="button"
                onClick={handleSwitchToRegister}
                className="text-xs font-semibold text-gold-light hover:underline pl-6"
              >
                Create account with {email.trim() || 'this email'} →
              </button>
            )}
            {showResendCta && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={resending}
                className="text-xs font-semibold text-gold-light hover:underline pl-6 disabled:opacity-50"
              >
                {resending ? 'Sending verification email...' : 'Resend confirmation email →'}
              </button>
            )}
          </div>
        )}

        {info && (
          <div role="status" className="flex items-start gap-2.5 rounded-lg bg-success/10 border border-success/50 p-3 text-sm text-ivory">
            <CheckCircle2 className="w-4 h-4 text-success mt-0.5 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'register' && (
            <>
              <FormField label="Full Name" htmlFor="auth-name" required>
                <div className="relative">
                  <User className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                  <Input
                    id="auth-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="pl-10"
                    disabled={submitting}
                  />
                </div>
              </FormField>

              <FormField label="Phone Number" htmlFor="auth-phone" hint="Used for delivery updates">
                <div className="relative">
                  <Phone className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                  <Input
                    id="auth-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="pl-10"
                    disabled={submitting}
                  />
                </div>
              </FormField>
            </>
          )}

          <FormField label="Email Address" htmlFor="auth-email" required>
            <div className="relative">
              <Mail className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-10"
                disabled={submitting}
              />
            </div>
          </FormField>

          {mode !== 'forgot' && (
            <FormField label="Password" htmlFor="auth-pass" required>
              <div className="relative">
                <LockKeyhole className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                <Input
                  id="auth-pass"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-11"
                  disabled={submitting}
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

          {mode === 'register' && (
            <>
              <FormField label="Confirm Password" htmlFor="auth-pass-confirm" required>
                <div className="relative">
                  <LockKeyhole className="w-4 h-4 text-taupe absolute left-3.5 top-3" aria-hidden="true" />
                  <Input
                    id="auth-pass-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-10"
                    disabled={submitting}
                  />
                </div>
              </FormField>

              <label className="flex items-start gap-2.5 text-xs text-cream cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#C9A45C]"
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" className="text-gold-light underline">
                    Terms &amp; Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy-policy" className="text-gold-light underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
            </>
          )}

          <Button type="submit" className="w-full" loading={submitting} disabled={!isConfigured}>
            {mode === 'register' ? 'Create Account' : mode === 'forgot' ? 'Send Recovery Link' : 'Sign In'}
          </Button>
        </form>

        <div className="pt-4 border-t border-gold-border/50 text-center space-y-2 text-xs text-cream">
          {mode === 'login' && (
            <>
              <p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setInfo('');
                  }}
                  className="text-gold hover:text-gold-light hover:underline"
                >
                  Forgot your password?
                </button>
              </p>
              <p>
                New to Bite &amp; Bliss?{' '}
                <Link to="/register" className="text-gold-light font-medium hover:underline">
                  Create an account
                </Link>
              </p>
            </>
          )}

          {mode === 'register' && (
            <p>
              Already have an account?{' '}
              <Link to="/login" className="text-gold-light font-medium hover:underline">
                Sign in
              </Link>
            </p>
          )}

          {mode === 'forgot' && (
            <p>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfo('');
                }}
                className="text-gold-light hover:underline"
              >
                Back to sign in
              </button>
            </p>
          )}

          <p className="pt-2 text-[11px] text-taupe leading-relaxed">
            Customers access shopping &amp; orders • Staff access Staff Portal &amp; Storefront • Admins access Admin, Staff &amp; Storefront.
          </p>
        </div>
      </div>
    </div>
  );
}
