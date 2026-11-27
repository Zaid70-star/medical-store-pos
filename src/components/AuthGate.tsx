import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  LogOut,
  Mail,
  Pill,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

interface AuthGateProps {
  user: User | null;
  authLoading: boolean;
  onBackToHome?: () => void;
}

export function AuthGate({ user, authLoading, onBackToHome }: AuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm px-8 py-6 text-center space-y-2">
          <div className="text-xl font-bold text-slate-900">ShifaPOS</div>
          <p className="text-sm text-slate-500">Loading pharmacy terminal...</p>
        </div>
      </div>
    );
  }

  if (user && !user.emailVerified) {
    const handleResend = async () => {
      setBusy(true);
      setErrorMsg(null);
      setInfoMsg(null);
      try {
        await sendEmailVerification(user);
        setInfoMsg(
          `Verification link sent to ${user.email}. Check your inbox and spam folder.`
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to send verification email.'
        );
      } finally {
        setBusy(false);
      }
    };

    const handleCheckVerified = async () => {
      setBusy(true);
      setErrorMsg(null);
      try {
        await user.reload();
        if (auth.currentUser?.emailVerified) {
          window.location.reload();
        } else {
          setErrorMsg(
            'Email is not verified yet. Please click the link in your email first.'
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not refresh account status.'
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white shadow-sm p-7 space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <Mail className="h-5 w-5 text-emerald-700" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Verify Your Email
              </h1>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            To protect your pharmacy inventory and sales ledger, please verify your
            email address before opening the Live Counter.
          </p>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <Button onClick={handleCheckVerified} disabled={busy}>
              <RefreshCw className="h-4 w-4" />
              I Have Verified My Email
            </Button>
            <Button variant="secondary" onClick={handleResend} disabled={busy}>
              <Mail className="h-4 w-4" />
              Resend Verification Link
            </Button>
            <Button variant="ghost" onClick={() => signOut(auth)} disabled={busy}>
              <LogOut className="h-4 w-4" />
              Sign Out / Use Google Instead
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        await sendEmailVerification(cred.user);
        setInfoMsg('Account created! Verification email sent.');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not enabled in this Firebase project yet. Enable it in Firebase Console → Authentication → Sign-in method, or sign in with Google above.'
        );
      } else if (code === 'auth/invalid-credential') {
        setErrorMsg('Invalid email or password.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists. Switch to Sign In.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Password must be at least 6 characters.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center p-6 lg:p-12">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Brand Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-sm p-8 lg:p-10 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Pill className="h-5 w-5" />
                </div>
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  ShifaPOS
                </span>
              </div>
              {onBackToHome && (
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  ← Back to Website
                </button>
              )}
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
                Modern Pharmacy POS &amp; Expiry-Safe Inventory
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Built for Pakistani medical stores and pharmacy chains. Track batch
                expiry dates, import wholesale stock via CSV, check out with atomic
                stock protection, and issue 80mm/58mm thermal receipts or WhatsApp bills in PKR.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="text-lg font-bold text-slate-900 tabular-nums">
                  ₨ PKR
                </div>
                <p className="text-[13px] text-slate-600 mt-1">
                  Cash, Card &amp; EasyPaisa / JazzCash billing
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
                  <Printer className="h-4 w-4 text-emerald-600" />
                  80 / 58mm
                </div>
                <p className="text-[13px] text-slate-600 mt-1">
                  Thermal roll &amp; instant WhatsApp bill
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  90-Day Alert
                </div>
                <p className="text-[13px] text-slate-600 mt-1">
                  Near-expiry warnings &amp; expired lock
                </p>
              </div>
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span>Multi-Tenant Isolated</span>
            <span aria-hidden="true">·</span>
            <span>Atomic Checkout</span>
            <span aria-hidden="true">·</span>
            <span>RFC 4180 CSV Import</span>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white shadow-sm p-7 flex flex-col justify-center space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Open Store Terminal
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Sign in to access your pharmacy inventory and counter ledger.
            </p>
          </div>

          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={handleGoogleSignIn}
            disabled={busy}
          >
            Continue with Google
          </Button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
              Or sign in with email
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <Tabs
            value={authMode}
            onValueChange={(v) => {
              setAuthMode(v as 'login' | 'signup');
              setErrorMsg(null);
            }}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Create Store</TabsTrigger>
            </TabsList>

            <TabsContent value={authMode}>
              <form onSubmit={handleEmailAuth} className="space-y-3.5 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Pharmacist Email</Label>
                  <Input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="store@example.pk"
                    autoComplete="email"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="auth-password">Password</Label>
                  <Input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    autoComplete={
                      authMode === 'login' ? 'current-password' : 'new-password'
                    }
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full"
                  disabled={busy}
                >
                  {busy
                    ? 'Please wait...'
                    : authMode === 'login'
                      ? 'Sign In with Email'
                      : 'Create Pharmacy Account'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
