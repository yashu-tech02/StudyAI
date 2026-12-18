import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  FileText,
  Layers,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';

const FEATURES = [
  {
    icon: BookOpen,
    title: 'Smart Material Upload',
    desc: 'Drag and drop PDF, DOCX, or TXT lecture notes. StudyAI extracts clean text and detects topics automatically.',
    color: '#2563eb',
    bg: '#eff6ff',
  },
  {
    icon: FileText,
    title: 'AI Study Summaries',
    desc: 'Switch between Quick Summaries, Detailed Explanations, and Exam Prep Notes with highlighted definitions.',
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
  {
    icon: Layers,
    title: 'Interactive Flashcards',
    desc: 'Practice with smooth flip cards, shuffle decks, and mark cards Easy or Difficult to focus on tough concepts.',
    color: '#059669',
    bg: '#ecfdf5',
  },
  {
    icon: CheckSquare,
    title: 'AI Practice Quizzes',
    desc: 'Generate Multiple Choice, True/False, and Short Answer tests with instant grading and clear explanations.',
    color: '#d97706',
    bg: '#fffbeb',
  },
  {
    icon: CalendarDays,
    title: 'Adaptive Study Planner',
    desc: 'Build a personalized exam timetable that gives extra revision time to hard and low-scoring topics.',
    color: '#2563eb',
    bg: '#eff6ff',
  },
  {
    icon: MessageSquare,
    title: 'AI Study Assistant & Analytics',
    desc: 'Ask questions grounded in your own notes and track strong vs. weak topics with interactive charts.',
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
];

export default function LandingPage() {
  return (
    <div style={{ minHeight: '100vh', background: '#ffffff' }}>
      {/* Top Navbar */}
      <header
        style={{
          borderBottom: '1px solid var(--border-color)',
          background: 'rgba(255,255,255,0.95)',
          position: 'sticky',
          top: 0,
          zIndex: 20,
        }}
      >
        <div
          style={{
            maxWidth: '1200px',
            margin: '0 auto',
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Logo size={38} />
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <Link to="/login" className="btn btn-secondary">
              Sign In
            </Link>
            <Link to="/register" className="btn btn-primary">
              Get Started Free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        style={{
          background: 'radial-gradient(circle at top right, #ede9fe 0%, #eff6ff 42%, #ffffff 78%)',
          padding: '72px 24px 64px',
        }}
      >
        <div style={{ maxWidth: '980px', margin: '0 auto', textAlign: 'center' }}>
          <span className="badge badge-purple" style={{ padding: '6px 14px', fontSize: '0.84rem', marginBottom: '18px' }}>
            <Sparkles size={14} /> Built for Smarter Exam Preparation
          </span>
          <h1
            style={{
              fontSize: 'clamp(2.1rem, 4.5vw, 3.4rem)',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              marginBottom: '18px',
            }}
          >
            Turn Your Lecture Notes Into{' '}
            <span
              style={{
                background: 'var(--gradient-brand)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Summaries, Quizzes &amp; Mastery
            </span>
          </h1>
          <p
            style={{
              fontSize: '1.12rem',
              color: 'var(--text-secondary)',
              maxWidth: '720px',
              margin: '0 auto 30px',
            }}
          >
            Upload your PDFs, Word documents, or text notes. StudyAI organizes your material into clear exam summaries,
            flashcards, adaptive practice quizzes, a personalized study schedule, and topic-wise analytics.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <Link to="/register" className="btn btn-primary" style={{ padding: '13px 26px', fontSize: '1rem' }}>
              Create Student Account <ArrowRight size={18} />
            </Link>
            <Link to="/login" className="btn btn-secondary" style={{ padding: '13px 24px', fontSize: '1rem' }}>
              Sign In to Dashboard
            </Link>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '24px',
              flexWrap: 'wrap',
              marginTop: '32px',
              color: 'var(--text-secondary)',
              fontSize: '0.9rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#059669" /> Supports PDF, DOCX &amp; TXT
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#059669" /> Grounded in Your Own Notes
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#059669" /> Private Student Workspace
            </span>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section style={{ maxWidth: '1160px', margin: '0 auto', padding: '56px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: '38px' }}>
          <h2 style={{ fontSize: '1.9rem', fontWeight: 700, marginBottom: '10px' }}>
            Everything You Need From Upload to Exam Day
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '620px', margin: '0 auto' }}>
            Follow a simple guided workflow designed for engineering and university students.
          </p>
        </div>

        <div className="grid-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="card card-hover">
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: feat.bg,
                    color: feat.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '14px',
                  }}
                >
                  <Icon size={22} />
                </div>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '8px' }}>{feat.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{
          borderTop: '1px solid var(--border-color)',
          padding: '24px',
          textAlign: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.88rem',
        }}
      >
        StudyAI — AI-Powered Personalized Learning and Assessment Platform
      </footer>
    </div>
  );
}
