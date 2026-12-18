import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  FileText,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DemoBanner from '../components/DemoBanner.jsx';
import { documentsApi, summariesApi, getErrorMessage } from '../services/api';

const MODES = [
  { id: 'quick', label: 'Quick Summary', desc: 'Fast 2-minute overview of core concepts' },
  { id: 'detailed', label: 'Detailed Summary', desc: 'Thorough breakdown with headings & explanations' },
  { id: 'exam_notes', label: 'Exam Preparation Notes', desc: 'High-yield definitions & likely exam points' },
];

export default function SummariesPage() {
  const [searchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('doc') || '');
  const [mode, setMode] = useState('quick');
  const [summaries, setSummaries] = useState([]);
  const [activeSummary, setActiveSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function init() {
      try {
        const [docs, sums] = await Promise.all([documentsApi.list(), summariesApi.list()]);
        setDocuments(docs);
        setSummaries(sums);
        if (!selectedDocId && docs.length > 0) {
          setSelectedDocId(String(docs[0].id));
        }
        if (sums.length > 0) {
          setActiveSummary(sums[0]);
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  const handleGenerate = async (regenerate = false) => {
    if (!selectedDocId) {
      setError('Please upload and select a study document first.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const result = await summariesApi.generate({
        document_id: Number(selectedDocId),
        mode,
        regenerate,
      });
      setActiveSummary(result);
      setSummaries((prev) => {
        const filtered = prev.filter((s) => s.id !== result.id);
        return [result, ...filtered];
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!activeSummary) return;
    await navigator.clipboard.writeText(activeSummary.plain_text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!activeSummary) return;
    const blob = new Blob([activeSummary.plain_text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSummary.document_name.replace(/\.[^.]+$/, '')}_${activeSummary.mode}_summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id) => {
    try {
      await summariesApi.remove(id);
      const updated = summaries.filter((s) => s.id !== id);
      setSummaries(updated);
      if (activeSummary?.id === id) {
        setActiveSummary(updated[0] || null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Summary Generator</h1>
          <p className="page-subtitle">
            Transform uploaded notes into clear, organized study summaries without invented facts.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Controls Card */}
      <div className="card" style={{ marginBottom: '22px' }}>
        <div className="grid-2" style={{ alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Select Study Material</label>
            <select
              className="form-select"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
            >
              <option value="">-- Choose a document --</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.original_filename} ({d.word_count} words)
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary"
              onClick={() => handleGenerate(false)}
              disabled={generating || !selectedDocId}
            >
              <Sparkles size={16} />
              {generating ? 'Generating Summary...' : 'Generate Summary'}
            </button>
            {activeSummary && (
              <button
                className="btn btn-secondary"
                onClick={() => handleGenerate(true)}
                disabled={generating}
              >
                <RefreshCw size={15} /> Regenerate
              </button>
            )}
          </div>
        </div>

        {/* Summary Mode Selector */}
        <div className="grid-3" style={{ marginTop: '16px' }}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              style={{
                textAlign: 'left',
                padding: '12px 14px',
                borderRadius: '12px',
                border: `2px solid ${mode === m.id ? 'var(--primary)' : 'var(--border-color)'}`,
                background: mode === m.id ? 'var(--primary-soft)' : '#ffffff',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.93rem', color: mode === m.id ? 'var(--primary)' : 'var(--text-primary)' }}>
                {m.label}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '3px' }}>{m.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)' }}>
        {/* Active Summary Display */}
        <div>
          {activeSummary ? (
            <div className="card">
              <DemoBanner isDemo={activeSummary.is_demo} contextLabel="This summary" />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
                <div>
                  <span className="badge badge-purple" style={{ marginBottom: '6px' }}>
                    {MODES.find((m) => m.id === activeSummary.mode)?.label || activeSummary.mode}
                  </span>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>{activeSummary.title}</h2>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn btn-secondary btn-sm" onClick={handleCopy}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={handleDownload}>
                    <Download size={14} /> Download
                  </button>
                </div>
              </div>

              {/* Overview */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: '#f8fafc',
                  border: '1px solid var(--border-color)',
                  marginBottom: '20px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--primary)', marginBottom: '4px' }}>
                  OVERVIEW
                </div>
                <p style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>{activeSummary.content.overview}</p>
              </div>

              {/* Structured Sections */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '22px' }}>
                {activeSummary.content.sections?.map((sec, idx) => (
                  <div key={idx} style={{ borderLeft: '3px solid var(--primary)', paddingLeft: '14px' }}>
                    <h3 style={{ fontSize: '1.06rem', fontWeight: 700, marginBottom: '6px' }}>{sec.heading}</h3>
                    {sec.subheadings?.length > 0 && (
                      <ul style={{ marginLeft: '18px', marginBottom: '8px', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                        {sec.subheadings.map((sub, sIdx) => (
                          <li key={sIdx}>{sub}</li>
                        ))}
                      </ul>
                    )}
                    <p style={{ fontSize: '0.94rem', color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
                      {sec.content}
                    </p>
                  </div>
                ))}
              </div>

              {/* Key Definitions */}
              {activeSummary.content.key_definitions?.length > 0 && (
                <div style={{ marginBottom: '22px' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <BookMarked size={17} color="#7c3aed" /> Key Definitions
                  </h3>
                  <div style={{ display: 'grid', gap: '10px' }}>
                    {activeSummary.content.key_definitions.map((def, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '11px 14px',
                          borderRadius: '10px',
                          background: '#f5f3ff',
                          border: '1px solid #ddd6fe',
                        }}
                      >
                        <strong style={{ color: '#5b21b6' }}>{def.term}: </strong>
                        <span style={{ color: 'var(--text-primary)', fontSize: '0.92rem' }}>{def.definition}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Exam Points */}
              {activeSummary.content.exam_points?.length > 0 && (
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '10px' }}>
                    Important Examination Points
                  </h3>
                  <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', listStyle: 'none' }}>
                    {activeSummary.content.exam_points.map((pt, idx) => (
                      <li
                        key={idx}
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          fontSize: '0.92rem',
                          color: '#065f46',
                        }}
                      >
                        • {pt}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
              <FileText size={38} style={{ marginBottom: '10px', opacity: 0.6 }} />
              <p>
                {loading
                  ? 'Loading summaries...'
                  : 'Select a document and click "Generate Summary" to view organized study notes.'}
              </p>
            </div>
          )}
        </div>

        {/* Saved Summaries Sidebar */}
        <div className="card" style={{ alignSelf: 'start' }}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '12px' }}>
            Saved Summaries ({summaries.length})
          </h2>
          {summaries.length === 0 ? (
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>No summaries generated yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {summaries.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setActiveSummary(s)}
                  style={{
                    padding: '11px 12px',
                    borderRadius: '10px',
                    border: `1px solid ${activeSummary?.id === s.id ? 'var(--primary)' : 'var(--border-color)'}`,
                    background: activeSummary?.id === s.id ? 'var(--primary-soft)' : '#f8fafc',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.document_name}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {MODES.find((m) => m.id === s.mode)?.label || s.mode}
                    </div>
                  </div>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(s.id);
                    }}
                    aria-label="Delete summary"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
