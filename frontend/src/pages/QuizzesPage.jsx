import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import DemoBanner from '../components/DemoBanner.jsx';
import { documentsApi, quizzesApi, getErrorMessage } from '../services/api';

export default function QuizzesPage() {
  const [searchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('doc') || '');
  const [numQuestions, setNumQuestions] = useState(5);
  const [difficulty, setDifficulty] = useState('medium');
  const [topic, setTopic] = useState('All Topics');
  const [questionType, setQuestionType] = useState('mcq');

  const [history, setHistory] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [startTime, setStartTime] = useState(null);
  const [quizResult, setQuizResult] = useState(null);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function init() {
      try {
        const [docs, hist] = await Promise.all([documentsApi.list(), quizzesApi.list()]);
        setDocuments(docs);
        setHistory(hist);
        if (!selectedDocId && docs.length > 0) {
          setSelectedDocId(String(docs[0].id));
        }
      } catch (err) {
        setError(getErrorMessage(err));
      }
    }
    init();
  }, []);

  const selectedDoc = documents.find((d) => String(d.id) === String(selectedDocId));

  const handleStartQuiz = async () => {
    if (!selectedDocId) {
      setError('Please upload and select a study document first.');
      return;
    }
    setError('');
    setGenerating(true);
    setQuizResult(null);
    try {
      const quiz = await quizzesApi.generate({
        document_id: Number(selectedDocId),
        num_questions: Number(numQuestions),
        difficulty,
        topic: topic || 'All Topics',
        question_type: questionType,
      });
      setActiveQuiz(quiz);
      setCurrentQIdx(0);
      setAnswers({});
      setStartTime(Date.now());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmitting(true);
    setError('');
    const elapsedSeconds = startTime ? Math.max(1, Math.round((Date.now() - startTime) / 1000)) : 0;
    try {
      const payload = {
        answers: activeQuiz.questions.map((q) => ({
          question_id: q.id,
          selected_answer: answers[q.id] || '',
        })),
        time_spent_seconds: elapsedSeconds,
      };
      const result = await quizzesApi.submit(activeQuiz.attempt_id, payload);
      setQuizResult(result);
      setActiveQuiz(null);
      const updatedHist = await quizzesApi.list();
      setHistory(updatedHist);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPastAttempt = async (attemptId) => {
    setError('');
    try {
      const data = await quizzesApi.get(attemptId);
      if (data.status === 'in_progress') {
        setActiveQuiz(data);
        setQuizResult(null);
        setCurrentQIdx(0);
        setAnswers({});
        setStartTime(Date.now());
      } else {
        setQuizResult(data);
        setActiveQuiz(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  // ============================================================
  // VIEW 1: ACTIVE QUIZ RUNNER (One question at a time)
  // ============================================================
  if (activeQuiz) {
    const q = activeQuiz.questions[currentQIdx];
    const progressPct = Math.round(((currentQIdx + 1) / activeQuiz.questions.length) * 100);
    const currentAnswer = answers[q.id] || '';
    const isLast = currentQIdx === activeQuiz.questions.length - 1;

    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">{activeQuiz.title}</h1>
            <p className="page-subtitle">
              Question {currentQIdx + 1} of {activeQuiz.questions.length} • {q.topic} ({q.difficulty})
            </p>
          </div>
          <button className="btn btn-secondary" onClick={() => setActiveQuiz(null)}>
            Exit Quiz
          </button>
        </div>

        <DemoBanner isDemo={activeQuiz.is_demo} contextLabel="These quiz questions" />
        {error && <div className="alert alert-error">{error}</div>}

        <div className="card" style={{ maxWidth: '780px', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 600, marginBottom: '8px' }}>
            <span>Quiz Progress</span>
            <span>{progressPct}%</span>
          </div>
          <div className="progress-track" style={{ marginBottom: '24px' }}>
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <span className="badge badge-blue">{q.question_type.replace('_', ' ').toUpperCase()}</span>
            <span className="badge badge-purple">{q.topic}</span>
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '20px' }}>
            {q.question_order}. {q.question_text}
          </h2>

          {q.question_type === 'short_answer' ? (
            <div className="form-group">
              <label className="form-label">Your Answer</label>
              <textarea
                rows={4}
                className="form-textarea"
                placeholder="Type your concise explanation here..."
                value={currentAnswer}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
              {q.options.map((opt, idx) => {
                const selected = currentAnswer === opt;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '12px',
                      border: `2px solid ${selected ? 'var(--primary)' : 'var(--border-color)'}`,
                      background: selected ? 'var(--primary-soft)' : '#ffffff',
                      fontWeight: selected ? 600 : 500,
                      color: 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    <span
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        border: `2px solid ${selected ? 'var(--primary)' : '#cbd5e1'}`,
                        background: selected ? 'var(--primary)' : 'transparent',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '18px' }}>
            <button
              className="btn btn-secondary"
              disabled={currentQIdx === 0}
              onClick={() => setCurrentQIdx((i) => i - 1)}
            >
              Previous
            </button>

            {isLast ? (
              <button className="btn btn-primary" onClick={handleSubmitQuiz} disabled={submitting}>
                {submitting ? 'Evaluating Answers...' : 'Submit Completed Quiz'}
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => setCurrentQIdx((i) => i + 1)}>
                Next Question <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // VIEW 2: QUIZ PERFORMANCE REPORT & ANSWER REVIEW
  // ============================================================
  if (quizResult) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Quiz Performance Report</h1>
            <p className="page-subtitle">{quizResult.title}</p>
          </div>
          <button className="btn btn-primary" onClick={() => setQuizResult(null)}>
            <RotateCcw size={16} /> New Quiz
          </button>
        </div>

        <DemoBanner isDemo={quizResult.is_demo} contextLabel="This quiz evaluation" />

        {/* Score Summary Banner */}
        <div className="grid-3" style={{ marginBottom: '22px' }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              <Award size={18} color="#2563eb" /> Final Score
            </div>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: '6px', color: quizResult.score_percentage >= 70 ? '#059669' : '#d97706' }}>
              {quizResult.score_percentage}%
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {quizResult.correct_count} of {quizResult.total_questions} correct
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              <Clock size={18} color="#7c3aed" /> Time Taken
            </div>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: '6px' }}>
              {quizResult.time_spent_seconds}s
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Difficulty: {quizResult.difficulty}
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: '6px' }}>Assessment Feedback</div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {quizResult.report?.verdict || 'Review each question below.'}
            </p>
          </div>
        </div>

        {/* Question-by-question review */}
        <div className="card">
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '16px' }}>Detailed Answer Review</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {quizResult.review.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: `1px solid ${item.is_correct ? '#a7f3d0' : '#fecaca'}`,
                  background: item.is_correct ? '#f0fdf4' : '#fef2f2',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span className="badge badge-slate">
                    Question {item.question_order} • {item.topic}
                  </span>
                  <span className={`badge ${item.is_correct ? 'badge-green' : 'badge-red'}`}>
                    {item.is_correct ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                    {item.is_correct ? 'Correct' : 'Incorrect'}
                  </span>
                </div>

                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '8px' }}>{item.question_text}</h3>
                <p style={{ fontSize: '0.9rem', marginBottom: '4px' }}>
                  <strong>Your Answer:</strong> {item.selected_answer}
                </p>
                {!item.is_correct && (
                  <p style={{ fontSize: '0.9rem', marginBottom: '6px', color: '#065f46' }}>
                    <strong>Correct Answer:</strong> {item.correct_answer}
                  </p>
                )}
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                  <strong>Explanation:</strong> {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // VIEW 3: QUIZ GENERATOR & ATTEMPT HISTORY
  // ============================================================
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Quiz Generator</h1>
          <p className="page-subtitle">
            Test your exam readiness with customized Multiple Choice, True/False, and Short Answer quizzes.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px' }}>Configure Your Practice Quiz</h2>
        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">Study Material</label>
            <select
              className="form-select"
              value={selectedDocId}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
                setTopic('All Topics');
              }}
            >
              <option value="">-- Choose document --</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.original_filename}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Topic or Chapter</label>
            <select className="form-select" value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="All Topics">All Topics</option>
              {(selectedDoc?.topics || []).map((t, idx) => (
                <option key={idx} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Question Type</label>
            <select className="form-select" value={questionType} onChange={(e) => setQuestionType(e.target.value)}>
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="true_false">True or False</option>
              <option value="short_answer">Short Answer</option>
              <option value="mixed">Mixed (All Types)</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label">Questions</label>
              <select className="form-select" value={numQuestions} onChange={(e) => setNumQuestions(Number(e.target.value))}>
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={10}>10 Questions</option>
                <option value={15}>15 Questions</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Difficulty</label>
              <select className="form-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </div>
        </div>

        <button className="btn btn-primary" onClick={handleStartQuiz} disabled={generating || !selectedDocId}>
          <Sparkles size={16} />
          {generating ? 'Generating Quiz...' : 'Generate & Start Quiz'}
        </button>
      </div>

      {/* Past Attempts */}
      <div className="card">
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px' }}>
          Previous Quiz Attempts ({history.length})
        </h2>
        {history.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            No quizzes attempted yet. Configure and start your first quiz above!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {history.map((att) => (
              <div
                key={att.attempt_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '13px 15px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-color)',
                  background: '#f8fafc',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{att.title}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {att.total_questions} questions • {att.question_type.replace('_', ' ')} • {att.difficulty}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {att.status === 'completed' ? (
                    <span className={`badge ${att.score_percentage >= 70 ? 'badge-green' : 'badge-amber'}`}>
                      Score: {att.score_percentage}% ({att.correct_count}/{att.total_questions})
                    </span>
                  ) : (
                    <span className="badge badge-blue">In Progress</span>
                  )}
                  <button className="btn btn-soft btn-sm" onClick={() => handleOpenPastAttempt(att.attempt_id)}>
                    <Play size={13} /> {att.status === 'completed' ? 'View Report' : 'Resume'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
