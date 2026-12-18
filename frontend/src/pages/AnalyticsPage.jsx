import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Layers,
  Lightbulb,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi, getErrorMessage } from '../services/api';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await analyticsApi.overview();
        setData(res);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="card">Loading performance analytics...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Performance Analytics</h1>
          <p className="page-subtitle">
            Real-time insights based on your completed quizzes, flashcards, and study sessions.
          </p>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid-4" style={{ marginBottom: '22px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>
            <span>Quizzes Attempted</span>
            <CheckCircle2 size={18} color="#2563eb" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: '8px' }}>
            {data.total_quizzes_attempted}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>
            <span>Average Quiz Score</span>
            <Award size={18} color="#7c3aed" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: '8px' }}>
            {data.total_quizzes_attempted > 0 ? `${data.average_quiz_score}%` : '—'}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>
            <span>Flashcards Completed</span>
            <Layers size={18} color="#059669" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: '8px' }}>
            {data.flashcards_completed} / {data.total_flashcards}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.86rem', fontWeight: 600 }}>
            <span>Total Study Time</span>
            <Clock size={18} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: '8px' }}>
            {data.total_study_minutes} min
          </div>
        </div>
      </div>

      {/* Strong vs Weak Topics + AI Recommendations */}
      <div className="grid-2" style={{ marginBottom: '22px' }}>
        <div className="card">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Lightbulb size={18} color="#7c3aed" /> AI Learning Recommendations
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.recommendations.map((rec, i) => (
              <div
                key={i}
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#f5f3ff',
                  border: '1px solid #ddd6fe',
                  fontSize: '0.92rem',
                  color: '#4c1d95',
                }}
              >
                {rec}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={18} color="#2563eb" /> Overall Progress &amp; Topic Mastery
          </h2>
          <div style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 600, marginBottom: '6px' }}>
              <span>Overall Learning Progress</span>
              <span>{data.overall_progress_percentage}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${Math.min(100, data.overall_progress_percentage)}%` }} />
            </div>
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#059669', marginBottom: '6px' }}>
                Strong Topics (&ge; 75%)
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {data.strong_topics.length > 0 ? (
                  data.strong_topics.map((t, i) => (
                    <span key={i} className="badge badge-green">
                      {t}
                    </span>
                  ))
                ) : (
                  <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>No strong topics recorded yet.</span>
                )}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#dc2626', marginBottom: '6px' }}>
                Weak Topics (&lt; 55%) — Needs Practice
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {data.weak_topics.length > 0 ? (
                  data.weak_topics.map((t, i) => (
                    <span key={i} className="badge badge-red">
                      {t}
                    </span>
                  ))
                ) : (
                  <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>No weak topics flagged right now.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid-2" style={{ marginBottom: '22px' }}>
        <div className="card">
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '14px' }}>Quiz Score Trend (%)</h2>
          {data.quiz_score_trend.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '36px 0', textAlign: 'center' }}>
              Complete at least one AI Quiz to visualize your score trend.
            </p>
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <AreaChart data={data.quiz_score_trend}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="score" stroke="#2563eb" strokeWidth={2.5} fill="url(#scoreGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '14px' }}>Topic-Wise Accuracy (%)</h2>
          {data.topic_performance.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '36px 0', textAlign: 'center' }}>
              Topic accuracy will appear here after you submit a quiz.
            </p>
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={data.topic_performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="accuracy_percentage" name="Accuracy %" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Topic Breakdown Table */}
      {data.topic_performance.length > 0 && (
        <div className="card">
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '14px' }}>Detailed Topic Performance</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '10px 8px' }}>Topic</th>
                  <th style={{ padding: '10px 8px' }}>Attempts</th>
                  <th style={{ padding: '10px 8px' }}>Correct / Total</th>
                  <th style={{ padding: '10px 8px' }}>Accuracy</th>
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px' }}>Guidance</th>
                </tr>
              </thead>
              <tbody>
                {data.topic_performance.map((row) => (
                  <tr key={row.topic} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px 8px', fontWeight: 600 }}>{row.topic}</td>
                    <td style={{ padding: '12px 8px' }}>{row.attempts_count}</td>
                    <td style={{ padding: '12px 8px' }}>
                      {row.correct_answers} / {row.total_questions}
                    </td>
                    <td style={{ padding: '12px 8px', fontWeight: 700 }}>{row.accuracy_percentage}%</td>
                    <td style={{ padding: '12px 8px' }}>
                      <span
                        className={`badge ${
                          row.strength_level === 'strong'
                            ? 'badge-green'
                            : row.strength_level === 'moderate'
                            ? 'badge-amber'
                            : 'badge-red'
                        }`}
                      >
                        {row.strength_level}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', color: 'var(--text-secondary)' }}>{row.recommendation_text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
