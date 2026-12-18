import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileText,
  Layers,
  Lightbulb,
  Upload,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { analyticsApi, documentsApi, plannerApi, getErrorMessage } from '../services/api';

export default function DashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function fetchAll() {
      try {
        const [ov, docs, scheds] = await Promise.all([
          analyticsApi.overview(),
          documentsApi.list(),
          plannerApi.listSchedules(),
        ]);
        if (!active) return;
        setOverview(ov);
        setDocuments(docs);
        setSchedules(scheds);
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchAll();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="card">Loading your dashboard...</div>;
  }

  const upcomingTasks = schedules
    .flatMap((s) => s.tasks || [])
    .filter((t) => !t.is_completed)
    .slice(0, 5);

  const journeySteps = [
    {
      label: 'Upload Study Material',
      done: (overview?.total_documents || 0) > 0,
      to: '/materials',
      cta: 'Upload Notes',
    },
    {
      label: 'Generate AI Summary',
      done: (overview?.total_summaries || 0) > 0,
      to: '/summaries',
      cta: 'Summarize',
    },
    {
      label: 'Create & Review Flashcards',
      done: (overview?.total_flashcards || 0) > 0,
      to: '/flashcards',
      cta: 'Flashcards',
    },
    {
      label: 'Complete Practice Quiz',
      done: (overview?.total_quizzes_attempted || 0) > 0,
      to: '/quizzes',
      cta: 'Take Quiz',
    },
    {
      label: 'Build Study Schedule',
      done: schedules.length > 0,
      to: '/planner',
      cta: 'Plan Exam',
    },
    {
      label: 'Review Analytics & Weak Topics',
      done: (overview?.topic_performance?.length || 0) > 0,
      to: '/analytics',
      cta: 'View Report',
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.full_name?.split(' ')[0] || 'Student'}</h1>
          <p className="page-subtitle">
            {user?.field_of_study} {user?.target_exam ? `• Preparing for ${user.target_exam}` : ''}
          </p>
        </div>
        <Link to="/materials" className="btn btn-primary">
          <Upload size={17} /> Upload Study Material
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Top KPI Cards */}
      <div className="grid-4" style={{ marginBottom: '22px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>Study Materials</span>
            <BookOpen size={18} color="#2563eb" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>
            {overview?.total_documents ?? 0}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {overview?.total_summaries ?? 0} AI summaries generated
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>Quiz Average</span>
            <Award size={18} color="#7c3aed" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>
            {overview?.total_quizzes_attempted ? `${overview.average_quiz_score}%` : '—'}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {overview?.total_quizzes_attempted ?? 0} quiz(zes) completed
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>Flashcards</span>
            <Layers size={18} color="#059669" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>
            {overview?.flashcards_completed ?? 0} / {overview?.total_flashcards ?? 0}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Mastered cards</div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>Study Time</span>
            <Clock size={18} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>
            {overview?.total_study_minutes ?? 0} min
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {overview?.tasks_completed ?? 0} planner task(s) done
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '22px' }}>
        {/* Guided Study Journey */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Your Exam Prep Journey</h2>
            <span className="badge badge-blue">{overview?.overall_progress_percentage ?? 0}% Overall</span>
          </div>
          <div className="progress-track" style={{ marginBottom: '16px' }}>
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, overview?.overall_progress_percentage ?? 0)}%` }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {journeySteps.map((step, idx) => (
              <div
                key={step.label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: step.done ? '#ecfdf5' : '#f8fafc',
                  border: `1px solid ${step.done ? '#a7f3d0' : 'var(--border-color)'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} color={step.done ? '#059669' : '#94a3b8'} />
                  <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                    {idx + 1}. {step.label}
                  </span>
                </div>
                <Link to={step.to} className="btn btn-soft btn-sm">
                  {step.cta} <ArrowRight size={13} />
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* AI Recommendations + Upcoming Tasks */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Lightbulb size={19} color="#7c3aed" />
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Personalized Recommendations</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(overview?.recommendations || []).map((rec, i) => (
                <div
                  key={i}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: '#f5f3ff',
                    border: '1px solid #ddd6fe',
                    fontSize: '0.9rem',
                    color: '#4c1d95',
                  }}
                >
                  {rec}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CalendarDays size={19} color="#2563eb" />
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Upcoming Study Tasks</h2>
              </div>
              <Link to="/planner" style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600 }}>
                Open Planner
              </Link>
            </div>
            {upcomingTasks.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                No pending tasks. Create a personalized exam schedule in Study Planner.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {upcomingTasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      background: '#f8fafc',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{t.topic}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {t.subject} • {t.scheduled_date} • {t.duration_minutes} min
                      </div>
                    </div>
                    <span className="badge badge-blue">{t.task_type.replace('_', ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Uploaded Documents */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Recent Study Materials</h2>
          <Link to="/materials" style={{ fontSize: '0.86rem', color: 'var(--primary)', fontWeight: 600 }}>
            Manage All
          </Link>
        </div>
        {documents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '26px 12px', color: 'var(--text-muted)' }}>
            No documents uploaded yet. Upload your first PDF, DOCX, or TXT notes to get started!
          </div>
        ) : (
          <div className="grid-3">
            {documents.slice(0, 3).map((doc) => (
              <div
                key={doc.id}
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  padding: '16px',
                  background: '#f8fafc',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span className="badge badge-blue">{doc.file_type}</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{doc.word_count} words</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem', marginBottom: '8px', wordBreak: 'break-word' }}>
                  {doc.original_filename}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                  <Link to={`/summaries?doc=${doc.id}`} className="btn btn-soft btn-sm">
                    <FileText size={13} /> Summary
                  </Link>
                  <Link to={`/quizzes?doc=${doc.id}`} className="btn btn-soft btn-sm">
                    <CheckSquare size={13} /> Quiz
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
