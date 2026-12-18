import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DemoBanner from '../components/DemoBanner.jsx';
import { documentsApi, flashcardsApi, getErrorMessage } from '../services/api';

export default function FlashcardsPage() {
  const [searchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('doc') || '');
  const [count, setCount] = useState(8);
  const [difficulty, setDifficulty] = useState('mixed');
  const [cards, setCards] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function init() {
      try {
        const [docs, fc] = await Promise.all([documentsApi.list(), flashcardsApi.list()]);
        setDocuments(docs);
        setCards(fc);
        if (!selectedDocId && docs.length > 0) setSelectedDocId(String(docs[0].id));
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  const filteredCards = cards.filter((c) => {
    if (filterStatus === 'all') return true;
    return c.mastery_status === filterStatus;
  });

  useEffect(() => {
    if (currentIdx >= filteredCards.length) {
      setCurrentIdx(0);
    }
    setFlipped(false);
  }, [filterStatus, filteredCards.length]);

  const activeCard = filteredCards[currentIdx] || null;

  const handleGenerate = async () => {
    if (!selectedDocId) {
      setError('Please upload and select a study document first.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const created = await flashcardsApi.generate({
        document_id: Number(selectedDocId),
        count: Number(count),
        difficulty,
      });
      setCards((prev) => [...created, ...prev]);
      setFilterStatus('all');
      setCurrentIdx(0);
      setFlipped(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleMark = async (status) => {
    if (!activeCard) return;
    try {
      const updated = await flashcardsApi.update(activeCard.id, {
        mastery_status: status,
        is_completed: status === 'easy',
      });
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setFlipped(false);
      if (currentIdx < filteredCards.length - 1) {
        setCurrentIdx((i) => i + 1);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleShuffle = () => {
    setCards((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setCurrentIdx(0);
    setFlipped(false);
  };

  const handleDeleteCard = async (id) => {
    try {
      await flashcardsApi.remove(id);
      setCards((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const completedCount = cards.filter((c) => c.is_completed).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Flashcards</h1>
          <p className="page-subtitle">
            Generate active-recall flashcards from your notes, flip to check answers, and track mastery.
          </p>
        </div>
        <div className="badge badge-green" style={{ padding: '8px 14px', fontSize: '0.86rem' }}>
          <CheckCircle2 size={15} /> {completedCount} / {cards.length} Completed
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Generator Controls */}
      <div className="card" style={{ marginBottom: '22px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Study Material</label>
            <select className="form-select" value={selectedDocId} onChange={(e) => setSelectedDocId(e.target.value)}>
              <option value="">-- Choose document --</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.original_filename}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Number of Cards</label>
            <select className="form-select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={5}>5 cards</option>
              <option value={8}>8 cards</option>
              <option value={12}>12 cards</option>
              <option value={15}>15 cards</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Difficulty</label>
            <select className="form-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="mixed">Mixed</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <button className="btn btn-primary" onClick={handleGenerate} disabled={generating || !selectedDocId}>
            <Sparkles size={16} />
            {generating ? 'Creating Cards...' : 'Generate Flashcards'}
          </button>
        </div>
      </div>

      {/* Filter & Shuffle Bar */}
      {cards.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All (${cards.length})` },
              { id: 'new', label: `New (${cards.filter((c) => c.mastery_status === 'new').length})` },
              { id: 'easy', label: `Easy (${cards.filter((c) => c.mastery_status === 'easy').length})` },
              { id: 'difficult', label: `Difficult (${cards.filter((c) => c.mastery_status === 'difficult').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`btn btn-sm ${filterStatus === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilterStatus(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button className="btn btn-secondary btn-sm" onClick={handleShuffle}>
            <Shuffle size={15} /> Shuffle Cards
          </button>
        </div>
      )}

      {activeCard ? (
        <div>
          <DemoBanner isDemo={activeCard.is_demo} contextLabel="This flashcard deck" />

          {/* Interactive 3D Flip Card */}
          <div className="flashcard-scene" style={{ marginBottom: '20px' }}>
            <div className={`flashcard-inner ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped((f) => !f)}>
              {/* Front */}
              <div className="flashcard-face">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="badge badge-blue">{activeCard.topic}</span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span className="badge badge-purple">{activeCard.difficulty}</span>
                    {activeCard.mastery_status !== 'new' && (
                      <span className={`badge ${activeCard.mastery_status === 'easy' ? 'badge-green' : 'badge-amber'}`}>
                        {activeCard.mastery_status}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ textAlign: 'center', padding: '16px 8px' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '10px' }}>
                    QUESTION ({currentIdx + 1} of {filteredCards.length})
                  </div>
                  <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>{activeCard.question}</h2>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontSize: '0.86rem', fontWeight: 600 }}>
                  <RotateCw size={14} /> Click card to reveal answer
                </div>
              </div>

              {/* Back */}
              <div className="flashcard-face flashcard-back">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="badge badge-purple">Answer • {activeCard.topic}</span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{activeCard.document_name}</span>
                </div>

                <div style={{ textAlign: 'center', padding: '16px 8px', overflowY: 'auto' }}>
                  <p style={{ fontSize: '1.08rem', lineHeight: 1.6, color: 'var(--text-primary)', fontWeight: 500 }}>
                    {activeCard.answer}
                  </p>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', color: 'var(--accent)', fontSize: '0.85rem', fontWeight: 600 }}>
                  <RotateCw size={14} /> Click card to flip back
                </div>
              </div>
            </div>
          </div>

          {/* Navigation & Mastery Controls */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '26px' }}>
            <button
              className="btn btn-secondary"
              disabled={currentIdx === 0}
              onClick={() => {
                setCurrentIdx((i) => Math.max(0, i - 1));
                setFlipped(false);
              }}
            >
              <ChevronLeft size={17} /> Previous
            </button>

            <button className="btn btn-warning" onClick={() => handleMark('difficult')}>
              <AlertTriangle size={16} /> Mark as Difficult
            </button>

            <button className="btn btn-success" onClick={() => handleMark('easy')}>
              <CheckCircle2 size={16} /> Mark as Easy
            </button>

            <button
              className="btn btn-secondary"
              disabled={currentIdx >= filteredCards.length - 1}
              onClick={() => {
                setCurrentIdx((i) => Math.min(filteredCards.length - 1, i + 1));
                setFlipped(false);
              }}
            >
              Next <ChevronRight size={17} />
            </button>

            <button
              className="btn btn-danger btn-sm"
              onClick={() => handleDeleteCard(activeCard.id)}
              title="Delete current flashcard"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
          <Layers size={38} style={{ marginBottom: '10px', opacity: 0.6 }} />
          <p>
            {loading
              ? 'Loading flashcards...'
              : 'No flashcards in this view yet. Select a study material and click "Generate Flashcards".'}
          </p>
        </div>
      )}
    </div>
  );
}
