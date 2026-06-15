// src/pages/AuthPage.jsx
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Mail, Lock, Phone, ArrowRight, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import {
  registerWithEmail, loginWithEmail, loginWithGoogle,
  loginAsGuest, sendPasswordReset, setupRecaptcha, sendPhoneOTP
} from '../firebase/authService';
import styles from './AuthPage.module.css';

const TABS = ['login', 'signup', 'phone'];

export default function AuthPage() {
  const [tab, setTab] = useState('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', phone: '', otp: '' });
  const [otpSent, setOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState(null);
  const navigate = useNavigate();

  const handle = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const withLoading = async (fn) => {
    setLoading(true);
    try { await fn(); } 
    catch (e) { toast.error(friendlyError(e.code || e.message)); }
    finally { setLoading(false); }
  };

  const handleEmailLogin = () => withLoading(async () => {
    await loginWithEmail(form.email, form.password);
    navigate('/');
  });

  const handleEmailSignup = () => withLoading(async () => {
    await registerWithEmail(form.email, form.password);
    toast.success('Account created! Please verify your email.');
    navigate('/onboarding');
  });

  const handleGoogle = () => withLoading(async () => {
    await loginWithGoogle();
    navigate('/');
  });

  const handleGuest = () => withLoading(async () => {
    await loginAsGuest();
    navigate('/');
  });

  const handlePasswordReset = () => withLoading(async () => {
    if (!form.email) { toast.error('Enter your email first'); return; }
    await sendPasswordReset(form.email);
    toast.success('Password reset email sent!');
  });

  const handleSendOTP = () => withLoading(async () => {
    const verifier = setupRecaptcha('recaptcha-container');
    const result = await sendPhoneOTP(form.phone, verifier);
    setConfirmationResult(result);
    setOtpSent(true);
    toast.success('OTP sent!');
  });

  const handleVerifyOTP = () => withLoading(async () => {
    await confirmationResult.confirm(form.otp);
    navigate('/onboarding');
  });

  return (
    <div className={styles.page}>
      {/* Background gradient */}
      <div className={styles.bg} />
      
      <div className={styles.container}>
        {/* Brand */}
        <motion.div 
          className={styles.brand}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className={styles.logo}>
            <span>U</span>
          </div>
          <h1 className={styles.brandName}>UChat</h1>
          <p className={styles.tagline}>Connect. Share. Belong.</p>
        </motion.div>

        {/* Card */}
        <motion.div 
          className={styles.card}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          {/* Tabs */}
          <div className={styles.tabs}>
            {['login', 'signup', 'phone'].map(t => (
              <button
                key={t}
                className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`}
                onClick={() => setTab(t)}
              >
                {t === 'login' ? 'Sign In' : t === 'signup' ? 'Sign Up' : 'Phone'}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
            >
              {/* Email forms */}
              {(tab === 'login' || tab === 'signup') && (
                <div className={styles.form}>
                  <InputField
                    icon={<Mail size={16} />}
                    type="email"
                    placeholder="Email address"
                    value={form.email}
                    onChange={handle('email')}
                    onKeyDown={e => e.key === 'Enter' && (tab === 'login' ? handleEmailLogin() : handleEmailSignup())}
                  />
                  <div className={styles.passwordField}>
                    <InputField
                      icon={<Lock size={16} />}
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Password"
                      value={form.password}
                      onChange={handle('password')}
                      onKeyDown={e => e.key === 'Enter' && (tab === 'login' ? handleEmailLogin() : handleEmailSignup())}
                    />
                    <button
                      className={styles.eyeBtn}
                      onClick={() => setShowPassword(s => !s)}
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {tab === 'login' && (
                    <button className={styles.forgotLink} onClick={handlePasswordReset}>
                      Forgot password?
                    </button>
                  )}

                  <PrimaryButton
                    onClick={tab === 'login' ? handleEmailLogin : handleEmailSignup}
                    loading={loading}
                  >
                    {tab === 'login' ? 'Sign In' : 'Create Account'}
                  </PrimaryButton>
                </div>
              )}

              {/* Phone form */}
              {tab === 'phone' && (
                <div className={styles.form}>
                  {!otpSent ? (
                    <>
                      <InputField
                        icon={<Phone size={16} />}
                        type="tel"
                        placeholder="+1 234 567 8900"
                        value={form.phone}
                        onChange={handle('phone')}
                      />
                      <div id="recaptcha-container" />
                      <PrimaryButton onClick={handleSendOTP} loading={loading}>
                        Send OTP
                      </PrimaryButton>
                    </>
                  ) : (
                    <>
                      <p className={styles.otpHint}>Enter the 6-digit code sent to {form.phone}</p>
                      <InputField
                        type="text"
                        placeholder="123456"
                        value={form.otp}
                        onChange={handle('otp')}
                        maxLength={6}
                        className={styles.otpInput}
                      />
                      <PrimaryButton onClick={handleVerifyOTP} loading={loading}>
                        Verify & Continue
                      </PrimaryButton>
                      <button className={styles.forgotLink} onClick={() => setOtpSent(false)}>
                        Change number
                      </button>
                    </>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Divider */}
          <div className={styles.divider}><span>or</span></div>

          {/* Social buttons */}
          <div className={styles.socials}>
            <SocialButton onClick={handleGoogle} disabled={loading}>
              <GoogleIcon />
              Continue with Google
            </SocialButton>
            <SocialButton onClick={handleGuest} disabled={loading} variant="ghost">
              Browse as Guest
            </SocialButton>
          </div>
        </motion.div>

        <p className={styles.legal}>
          By continuing, you agree to UChat's{' '}
          <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>
        </p>
      </div>
    </div>
  );
}

const InputField = ({ icon, className = '', ...props }) => (
  <div className={styles.inputWrap}>
    {icon && <span className={styles.inputIcon}>{icon}</span>}
    <input className={`${styles.input} ${icon ? styles.inputWithIcon : ''} ${className}`} {...props} />
  </div>
);

const PrimaryButton = ({ children, loading, onClick, ...props }) => (
  <button className={styles.primaryBtn} onClick={onClick} disabled={loading} {...props}>
    {loading ? <Loader2 size={18} className="animate-spin" /> : (
      <>{children} <ArrowRight size={16} /></>
    )}
  </button>
);

const SocialButton = ({ children, variant = 'outline', ...props }) => (
  <button className={`${styles.socialBtn} ${variant === 'ghost' ? styles.socialGhost : ''}`} {...props}>
    {children}
  </button>
);

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

const friendlyError = (code) => {
  const map = {
    'auth/user-not-found': 'No account found with this email',
    'auth/wrong-password': 'Incorrect password',
    'auth/email-already-in-use': 'An account with this email already exists',
    'auth/weak-password': 'Password must be at least 6 characters',
    'auth/invalid-email': 'Please enter a valid email address',
    'auth/too-many-requests': 'Too many attempts. Please try again later',
    'auth/network-request-failed': 'Network error. Check your connection',
    'auth/invalid-verification-code': 'Invalid OTP code',
  };
  return map[code] || 'Something went wrong. Please try again.';
};
