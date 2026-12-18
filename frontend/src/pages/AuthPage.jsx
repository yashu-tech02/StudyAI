import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  Target,
  User,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { authApi, getErrorMessage } from '../services/api';

export default function AuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpInfo, setOtpInfo] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldOfStudy, setFieldOfStudy] = useState('Mechanical Engineering');
  const [targetExam, setTargetExam] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetStep, setResetStep] = useState('none'); // 'none' | 'request' | 'verify'

  const handleRequestOtp = async (cleanEmail) => {
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await authApi.requestResetOtp({ email: cleanEmail });
      setOtpInfo(res);
      setOtpCode('');
      setResetStep('verify');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const cleanEmail = email.trim().toLowerCase();

    if (!isRegister && resetStep === 'request') {
      await handleRequestOtp(cleanEmail);
      return;
    }

    if (!isRegister && resetStep === 'verify') {
      if (password !== confirmPassword) {
        setError('New password and confirm password do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.verifyResetOtp({
          email: cleanEmail,
          otp: otpCode.trim(),
          new_password: password,
        });
        setSuccessMsg(res.message || 'Password reset successfully. You can now sign in.');
        setResetStep('none');
        setOtpInfo(null);
        setOtpCode('');
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (isRegister && password !== confirmPassword) {
      setError('Password and confirm password do not match. Please re-check them.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        await register({
          full_name: fullName.trim(),
          email: cleanEmail,
          password,
          field_of_study: fieldOfStudy,
          target_exam: targetExam,
        });
      } else {
        await login(cleanEmail, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at top left, #eff6ff 0%, #f5f3ff 45%, #f8fafc 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div style={{ marginBottom: '24px' }}>
        <Link to="/">
          <Logo size={42} />
        </Link>
      </div>

      <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '32px', boxShadow: 'var(--shadow-lg)' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '6px' }}>
          {isRegister
            ? 'Create your student account'
            : resetStep === 'request'
            ? 'Reset your password'
            : resetStep === 'verify'
            ? 'Verify Email OTP'
            : 'Welcome back'}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '22px' }}>
          {isRegister
            ? 'Start organizing your notes, flashcards, quizzes, and exam schedule.'
            : resetStep === 'request'
            ? 'Enter your registered email address to receive a 6-digit verification code.'
            : resetStep === 'verify'
            ? `Enter the 6-digit OTP sent for ${email.trim().toLowerCase()} and choose a new password.`
            : 'Sign in to access your study materials and progress.'}
        </p>

        {error && (
          <div className="alert alert-error">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="alert alert-success">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{successMsg}</span>
          </div>
        )}

        {!isRegister && resetStep === 'verify' && otpInfo?.delivery_mode === 'demo' && otpInfo?.demo_otp && (
          <div className="alert alert-warning" style={{ marginBottom: '16px' }}>
            <KeyRound size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.86rem' }}>
              <strong>Demo Email Mode (No SMTP Configured):</strong> Use verification code{' '}
              <strong style={{ fontSize: '1rem', letterSpacing: '2px' }}>{otpInfo.demo_otp}</strong>{' '}
              (valid for {otpInfo.expires_in_minutes} minutes). Configure SMTP in <code>.env</code> to send real emails.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className="form-group">
              <label className="form-label" htmlFor="fullName">Full Name</label>
              <div style={{ position: 'relative' }}>
                <User size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                <input
                  id="fullName"
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '38px' }}
                  placeholder="e.g. Aarav Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="email">
              {!isRegister && resetStep !== 'none' ? 'Registered Email Address' : 'Email Address'}
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
              <input
                id="email"
                type="email"
                className="form-input"
                style={{ paddingLeft: '38px', background: resetStep === 'verify' ? '#f1f5f9' : '#ffffff' }}
                placeholder="student@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!isRegister && resetStep === 'verify'}
                required
              />
            </div>
          </div>

          {!isRegister && resetStep === 'verify' && (
            <div className="form-group">
              <label className="form-label" htmlFor="otpCode">6-Digit Verification OTP</label>
              <div style={{ position: 'relative' }}>
                <KeyRound size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                <input
                  id="otpCode"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  className="form-input"
                  style={{ paddingLeft: '38px', letterSpacing: '3px', fontWeight: 700 }}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </div>
            </div>
          )}

          {(isRegister || resetStep === 'none' || resetStep === 'verify') && (
            <div className="form-group">
              <label className="form-label" htmlFor="password">
                {resetStep === 'verify' && !isRegister ? 'New Password' : 'Password'}
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingLeft: '38px', paddingRight: '42px' }}
                  placeholder={isRegister || resetStep === 'verify' ? 'Minimum 6 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '10px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    padding: '2px',
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}

          {(isRegister || resetStep === 'verify') && (
            <div className="form-group">
              <label className="form-label" htmlFor="confirmPassword">
                {resetStep === 'verify' && !isRegister ? 'Confirm New Password' : 'Confirm Password'}
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                <input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingLeft: '38px' }}
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
            </div>
          )}

          {isRegister && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fieldOfStudy">Field of Study</label>
                <div style={{ position: 'relative' }}>
                  <GraduationCap size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                  <input
                    id="fieldOfStudy"
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '38px' }}
                    placeholder="e.g. Mechanical Engineering"
                    value={fieldOfStudy}
                    onChange={(e) => setFieldOfStudy(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="targetExam">Target Exam (Optional)</label>
                <div style={{ position: 'relative' }}>
                  <Target size={16} style={{ position: 'absolute', left: '12px', top: '13px', color: 'var(--text-muted)' }} />
                  <input
                    id="targetExam"
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '38px' }}
                    placeholder="e.g. Thermodynamics Final / GATE"
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '12px', marginTop: '6px' }}
            disabled={submitting}
          >
            {submitting
              ? 'Please wait...'
              : isRegister
              ? 'Create Account'
              : resetStep === 'request'
              ? 'Send Verification OTP'
              : resetStep === 'verify'
              ? 'Verify OTP & Update Password'
              : 'Sign In'}
            {!submitting && <ArrowRight size={17} />}
          </button>
        </form>

        {!isRegister && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap', marginTop: '14px' }}>
            {resetStep === 'verify' && (
              <button
                type="button"
                onClick={() => handleRequestOtp(email.trim().toLowerCase())}
                disabled={submitting}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent)',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                }}
              >
                Resend OTP
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setResetStep((prev) => (prev === 'none' ? 'request' : 'none'));
                setOtpInfo(null);
                setOtpCode('');
                setError('');
                setSuccessMsg('');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary)',
                fontSize: '0.88rem',
                fontWeight: 600,
              }}
            >
              {resetStep === 'none' ? 'Forgot password? Reset with Email OTP' : 'Back to Sign In'}
            </button>
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          {isRegister ? (
            <>
              Already have an account?{' '}
              <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                Sign In
              </Link>
            </>
          ) : (
            <>
              New to StudyAI?{' '}
              <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                Create an account
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
