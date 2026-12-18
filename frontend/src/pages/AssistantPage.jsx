import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Bot, Send, Sparkles, Trash2, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import DemoBanner from '../components/DemoBanner.jsx';
import { assistantApi, documentsApi, getErrorMessage } from '../services/api';

const QUICK_PROMPTS = [
  'Explain this topic in simple words',
  'Give me a practical example',
  'Explain the key formulas in this material',
  'Generate 5 important examination questions',
  'Explain this topic step by step',
];

export default function AssistantPage() {
  const [searchParams] = useSearchParams();
  const { aiStatus } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('doc') || '');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    async function init() {
      try {
        const [docs, hist] = await Promise.all([documentsApi.list(), assistantApi.history()]);
        setDocuments(docs);
        setMessages(hist);
        if (!selectedDocId && docs.length > 0) setSelectedDocId(String(docs[0].id));
      } catch (err) {
        setError(getErrorMessage(err));
      }
    }
    init();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textToSend) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || sending) return;
    setError('');
    setInput('');
    setSending(true);

    const tempUserMsg = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: msg,
      source_reference: '',
      is_demo: false,
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const reply = await assistantApi.chat({
        message: msg,
        document_id: selectedDocId ? Number(selectedDocId) : null,
      });
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await assistantApi.clearHistory();
      setMessages([]);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 125px)', minHeight: '520px' }}>
      <div className="page-header" style={{ marginBottom: '14px' }}>
        <div>
          <h1 className="page-title">AI Study Assistant</h1>
          <p className="page-subtitle">
            Ask questions about your uploaded notes, formulas, definitions, or exam concepts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: '230px' }}
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
          >
            <option value="">All / General Study Help</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                Source: {d.original_filename}
              </option>
            ))}
          </select>
          {messages.length > 0 && (
            <button className="btn btn-secondary btn-sm" onClick={handleClear}>
              <Trash2 size={14} /> Clear Chat
            </button>
          )}
        </div>
      </div>

      <DemoBanner isDemo={aiStatus?.is_demo_mode} contextLabel="Assistant responses" />
      {error && <div className="alert alert-error">{error}</div>}

      {/* Quick Prompt Suggestions */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => sendMessage(p)}
            disabled={sending}
          >
            <Sparkles size={13} /> {p}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div
        className="card"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', margin: 'auto', maxWidth: '460px', color: 'var(--text-muted)' }}>
              <Bot size={42} color="#7c3aed" style={{ marginBottom: '10px' }} />
              <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>Ask StudyAI Anything About Your Notes</h3>
              <p style={{ fontSize: '0.9rem' }}>
                Select an uploaded document above and ask for simple explanations, worked examples, formula breakdowns, or
                practice exam questions.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isUser ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    style={{
                      maxWidth: '80%',
                      padding: '13px 16px',
                      borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      background: isUser ? 'var(--gradient-brand)' : '#f8fafc',
                      color: isUser ? '#ffffff' : 'var(--text-primary)',
                      border: isUser ? 'none' : '1px solid var(--border-color)',
                      whiteSpace: 'pre-wrap',
                      fontSize: '0.94rem',
                      lineHeight: 1.6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', fontSize: '0.76rem', opacity: 0.85, fontWeight: 700 }}>
                      {isUser ? <User size={13} /> : <Bot size={13} />}
                      {isUser ? 'You' : 'StudyAI Assistant'}
                    </div>
                    {m.content}
                  </div>
                  {!isUser && m.source_reference && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      <BookOpen size={12} /> Source: {m.source_reference}
                    </div>
                  )}
                </div>
              );
            })
          )}
          {sending && (
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>StudyAI is reviewing your material...</div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Chat Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          style={{
            padding: '14px 16px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            gap: '10px',
            background: '#ffffff',
          }}
        >
          <input
            className="form-input"
            placeholder="Ask a question about your uploaded study material..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
            <Send size={16} /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
