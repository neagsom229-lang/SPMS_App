// frontend/src/components/Login.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import { 
  Mail, Lock, Eye, EyeOff, ArrowRight, Shield,
  AlertCircle, Clock, RefreshCw
} from 'lucide-react';

// Empty VITE_GOOGLE_CLIENT_ID hides the Google button entirely.
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
// A client ID that is not authorised for loopback origins makes Google's GSI
// script fail with a 403 on local dev / e2e hosts. Do not load it there: this
// keeps local flows error-free without changing production sign-in.
const IS_LOOPBACK = typeof window !== 'undefined' &&
  /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i.test(window.location.hostname);
const GOOGLE_ENABLED = Boolean(GOOGLE_CLIENT_ID) && !IS_LOOPBACK;

const Login = () => {
  const navigate = useNavigate();
  const { login, loginWithGoogle, verifyLoginOtp, isLocked, getLockRemaining, formatLockTime, isSuperAdmin, user } = useAuth();
  
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lockRemaining, setLockRemaining] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [otpStep, setOtpStep] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpMethod, setOtpMethod] = useState('sms');

  // ===== CHECK LOCK STATUS =====
  useEffect(() => {
    if (isLocked) {
      const updateLockTime = () => {
        const remaining = getLockRemaining();
        setLockRemaining(remaining);
      };
      updateLockTime();
      const interval = setInterval(updateLockTime, 1000);
      return () => clearInterval(interval);
    }
  }, [isLocked, getLockRemaining]);

  // ===== REDIRECT IF ALREADY LOGGED IN =====
  // A user who must still change their password is sent to the change-password
  // screen instead of the dashboard (the API would reject every call with
  // PASSWORD_CHANGE_REQUIRED anyway).
  useEffect(() => {
    if (user) {
      navigate(user.mustChangePassword ? '/change-password' : '/dashboard');
    }
  }, [user, navigate]);

  // ===== GOOGLE SIGN-IN (Google Identity Services) =====
  const googleBtnRef = useRef(null);

  const handleGoogleCredential = useCallback(async (response) => {
    if (!response?.credential) return;
    setLoading(true);
    try {
      const result = await loginWithGoogle(response.credential);
      if (result.success) {
        toast.success('Welcome back! 🎉');
        if (result.user?.mustChangePassword) navigate('/change-password');
        else if (result.user?.isSuperAdmin) navigate('/admin');
        else navigate('/dashboard');
      }
      // Failures already surface as toasts from loginWithGoogle.
    } catch (error) {
      console.error('Google sign-in error:', error.response?.status, error.message);
      toast.error('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [loginWithGoogle, navigate]);

  useEffect(() => {
    if (!GOOGLE_ENABLED) return undefined;

    const initGoogle = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      if (googleBtnRef.current) {
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: 340,
          text: 'signin_with',
        });
      }
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return undefined;
    }

    const scriptId = 'google-gsi-client';
    let script = document.getElementById(scriptId);
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', initGoogle);
    return () => script.removeEventListener('load', initGoogle);
  }, [handleGoogleCredential]);

  // ===== HANDLE SUBMIT =====
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (isLocked) {
      toast.error('⛔ Account is locked. Please wait.');
      return;
    }

    if (otpStep) {
      if (!otpCode.trim()) { toast.error('Enter the verification code'); return; }
      setLoading(true);
      try {
        const result = await verifyLoginOtp(challengeToken, otpCode.trim());
        if (result.success) {
          if (result.user?.mustChangePassword) navigate('/change-password');
          else if (result.user?.isSuperAdmin) navigate('/admin');
          else navigate('/dashboard');
        } else {
          toast.error(result.error || 'Verification failed');
        }
      } finally {
        setLoading(false);
      }
      return;
    }
    
    if (!formData.username.trim() || !formData.password.trim()) {
      toast.error('Please enter both username and password');
      return;
    }
    
    setLoading(true);
    
    try {
      const result = await login(formData.username, formData.password);
      
      if (result.success) {
        toast.success('Welcome back! 🎉');
        if (result.user?.mustChangePassword) {
          navigate('/change-password');
        } else if (isSuperAdmin) {
          navigate('/admin');
        } else {
          navigate('/dashboard');
        }
      } else if (result.otpRequired) {
        setOtpStep(true);
        setChallengeToken(result.challengeToken);
        setOtpPhone(result.phone || '');
        setOtpMethod(result.method || (result.phone ? 'sms' : 'totp'));
        toast.success(result.method === 'totp' ? 'Enter your authenticator code' : 'Verification code sent to your phone');
      } else if (result.locked) {
        toast.error(`⛔ ${result.error}`);
      } else if (result.attempts) {
        setFailedAttempts(result.attempts);
        toast.error(`Invalid credentials. ${5 - result.attempts} attempts remaining.`);
      } else {
        toast.error(result.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error.response?.status, error.message);
      toast.error('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ===== HANDLE INPUT CHANGE =====
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 bg-white/10 backdrop-blur-sm px-6 py-3 rounded-2xl border border-white/10">
            <Shield className="w-8 h-8 text-indigo-400" />
            <span className="text-2xl font-bold text-white">SPMS</span>
          </div>
          <h2 className="text-white text-xl font-semibold mt-4">Welcome Back</h2>
          <p className="text-indigo-200 text-sm">Sign in to your account to continue</p>
        </div>

        {/* Lock Warning */}
        {isLocked && (
          <div className="mb-4 p-4 bg-red-500/20 border border-red-500/30 rounded-xl text-red-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Account Temporarily Locked</p>
              <p className="text-sm opacity-90">
                Too many failed login attempts. Please wait <strong>{formatLockTime(lockRemaining)}</strong> before trying again.
              </p>
            </div>
          </div>
        )}

        {/* Failed Attempts Warning */}
        {failedAttempts > 0 && failedAttempts < 5 && (
          <div className="mb-4 p-3 bg-yellow-500/20 border border-yellow-500/30 rounded-xl text-yellow-200 flex items-center gap-3 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              {5 - failedAttempts} login attempts remaining. After 5 failed attempts, your account will be locked.
            </span>
          </div>
        )}

        {/* Login Form */}
        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/10 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-5">
            {!otpStep ? (
              <>
                {/* Username */}
                <div>
                  <label className="block text-sm font-medium text-indigo-200 mb-1.5">Username</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-indigo-300" />
                    <input
                      type="text"
                      name="username"
                      value={formData.username}
                      onChange={handleChange}
                      placeholder="Enter your username"
                      disabled={loading || isLocked}
                      className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-indigo-300/50 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent transition-all duration-200 disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-medium text-indigo-200 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-indigo-300" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="Enter your password"
                      disabled={loading || isLocked}
                      className="w-full pl-10 pr-12 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-indigo-300/50 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent transition-all duration-200 disabled:opacity-50"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-indigo-300 hover:text-white transition-colors">
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm text-indigo-200">
                    <input type="checkbox" className="rounded border-white/20 bg-white/5 text-indigo-500 focus:ring-indigo-400" />
                    Remember me
                  </label>
                  <span className="text-sm text-indigo-300" title="Password resets are performed by your administrator">Forgot password? Contact admin</span>
                </div>
              </>
            ) : (
              <div>
                <p className="text-sm text-indigo-200 mb-3">
                  {otpMethod === 'totp'
                    ? <>Enter the 6-digit code from your <span className="font-semibold text-white">authenticator app</span>.</>
                    : <>Enter the 6-digit code sent to <span className="font-semibold text-white">{otpPhone || 'your phone'}</span>.</>}
                </p>
                <label className="block text-sm font-medium text-indigo-200 mb-1.5">{otpMethod === 'totp' ? 'Authenticator code' : 'Verification code'}</label>
                <div className="relative">
                  <Shield className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-indigo-300" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    disabled={loading}
                    className="w-full pl-10 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-indigo-300/50 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent transition-all duration-200 disabled:opacity-50 tracking-widest"
                  />
                </div>
                <button type="button" onClick={() => { setOtpStep(false); setOtpCode(''); setChallengeToken(''); setOtpMethod('sms'); }} className="mt-3 text-sm text-indigo-300 hover:text-white">
                  Back to login
                </button>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading || isLocked}
              className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-semibold rounded-xl hover:shadow-lg transition-all duration-300 hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  {otpStep ? 'Verifying...' : 'Signing in...'}
                </>
              ) : isLocked ? (
                <>
                  <Clock className="w-5 h-5" />
                  Locked ({formatLockTime(lockRemaining)})
                </>
              ) : (
                <>
                  {otpStep ? 'Verify code' : 'Sign In'}
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>

            {!otpStep && (
              <p className="text-center text-sm text-indigo-200">
                Don&apos;t have an account?{' '}
                <Link to="/register" className="text-white font-medium hover:underline">Create one</Link>
              </p>
            )}
          </form>

          {/* Google sign-in (only when configured and authorised for this origin) */}
          {!otpStep && GOOGLE_ENABLED && (
            <>
              <div className="flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-indigo-200/70 uppercase tracking-wide">or continue with</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>
              <div ref={googleBtnRef} className="flex justify-center min-h-[44px]" />
            </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-indigo-300/50 mt-6">
          Protected by secure authentication 🔒
        </p>
      </div>
    </div>
  );
};

export default Login;