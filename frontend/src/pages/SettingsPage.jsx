import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Save, Sparkles, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { authApi, getErrorMessage } from '../services/api';

export default function SettingsPage() {
  const { user, aiStatus, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [fieldOfStudy, setFieldOfStudy] = useState(user?.field_of_study || '');
  const [targetExam, setTargetExam] = useState(user?.target_exam || '');
  const [dailyGoal, setDailyGoal] = useState(user?.daily_study_goal_minutes || 120);
  const [profileMsg, setProfileMsg] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState(null);
  const [savingPw, setSavingPw] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      await authApi.updateProfile({
        full_name: fullName,
        field_of_study: fieldOfStudy,
        target_exam: targetExam,
        daily_study_goal_minutes: Number(dailyGoal),
      });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Student profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg(null);
    setSavingPw(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg({ type: 'success', text: 'Password changed successfully.' });
    } catch (err) {
      setPasswordMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage your student profile, study goal, password, and AI connection status.</p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '22px' }}>
        {/* Student Profile */}
        <div className="card">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={18} color="#2563eb" /> Student Profile
          </h2>

          {profileMsg && (
            <div className={`alert alert-${profileMsg.type === 'success' ? 'success' : 'error'}`}>
              {profileMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveProfile}>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input className="form-input" value={user?.email || ''} disabled style={{ background: '#f1f5f9' }} />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input className="form-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Field of Study</label>
              <input className="form-input" value={fieldOfStudy} onChange={(e) => setFieldOfStudy(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Target Exam</label>
              <input className="form-input" value={targetExam} onChange={(e) => setTargetExam(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Daily Study Goal (Minutes)</label>
              <input
                type="number"
                min="15"
                max="720"
                className="form-input"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        {/* Security & AI Integration Info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="card">
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <KeyRound size={18} color="#7c3aed" /> Change Password
            </h2>

            {passwordMsg && (
              <div className={`alert alert-${passwordMsg.type === 'success' ? 'success' : 'error'}`}>
                {passwordMsg.text}
              </div>
            )}

            <form onSubmit={handleChangePassword}>
              <div className="form-group">
                <label className="form-label">Current Password</label>
                <input
                  type="password"
                  className="form-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">New Password (min 6 characters)</label>
                <input
                  type="password"
                  className="form-input"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={savingPw}>
                {savingPw ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} color="#7c3aed" /> AI Engine Status
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <CheckCircle2 size={16} color={aiStatus?.is_demo_mode ? '#d97706' : '#059669'} />
              <strong>
                {aiStatus?.is_demo_mode
                  ? 'Demo Mode (Built-in Document Extractor)'
                  : `Live AI Connected (${aiStatus?.provider?.toUpperCase()} — ${aiStatus?.model})`}
              </strong>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {aiStatus?.message ||
                'API keys are stored securely on the backend inside your .env file and are never exposed in the browser.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
