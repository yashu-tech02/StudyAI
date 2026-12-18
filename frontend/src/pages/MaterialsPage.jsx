import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  CheckSquare,
  Eye,
  FileText,
  Layers,
  MessageSquare,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { documentsApi, getErrorMessage } from '../services/api';

const ALLOWED_EXTS = ['.pdf', '.docx', '.txt'];
const MAX_SIZE_MB = 20;

export default function MaterialsPage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const fileInputRef = useRef(null);

  const loadDocs = async () => {
    try {
      const list = await documentsApi.list();
      setDocuments(list);
    } catch (err) {
      setStatusMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleFile = async (file) => {
    if (!file) return;
    setStatusMsg(null);
    setSelectedFileName(file.name);

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setStatusMsg({
        type: 'error',
        text: `Unsupported format for "${file.name}". Please upload a PDF, DOCX, or TXT file.`,
      });
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setStatusMsg({
        type: 'error',
        text: `File "${file.name}" is larger than ${MAX_SIZE_MB} MB.`,
      });
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const uploaded = await documentsApi.upload(file, setUploadProgress);
      setDocuments((prev) => [uploaded, ...prev]);
      setPreviewDoc(uploaded);
      setStatusMsg({
        type: 'success',
        text: `"${uploaded.original_filename}" uploaded and processed (${uploaded.word_count} words extracted).`,
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePreview = async (docId) => {
    try {
      const detail = await documentsApi.get(docId);
      setPreviewDoc(detail);
    } catch (err) {
      setStatusMsg({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete "${doc.original_filename}" and all summaries, flashcards, and quizzes created from it?`)) {
      return;
    }
    try {
      await documentsApi.remove(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      setStatusMsg({ type: 'info', text: `Deleted "${doc.original_filename}".` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Study Materials</h1>
          <p className="page-subtitle">
            Upload your lecture notes, textbooks, or handouts (PDF, DOCX, TXT) to power all AI study tools.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className={`alert alert-${statusMsg.type === 'error' ? 'error' : statusMsg.type === 'success' ? 'success' : 'info'}`}>
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Drag & Drop Uploader */}
      <div
        className={`dropzone ${dragging ? 'dragging' : ''}`}
        style={{ marginBottom: '24px' }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const droppedFile = e.dataTransfer.files?.[0];
          handleFile(droppedFile);
        }}
        onClick={() => !uploading && fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt"
          style={{ display: 'none' }}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <UploadCloud size={40} color="#2563eb" style={{ marginBottom: '10px' }} />
        <h3 style={{ fontSize: '1.12rem', fontWeight: 700, marginBottom: '6px' }}>
          {uploading ? `Uploading "${selectedFileName}"...` : 'Drag & drop your study file here'}
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '14px' }}>
          Supported formats: PDF, DOCX, TXT (up to {MAX_SIZE_MB} MB)
        </p>

        {uploading ? (
          <div style={{ maxWidth: '340px', margin: '0 auto' }}>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 600, marginTop: '6px' }}>
              {uploadProgress}% uploaded — extracting readable text...
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
          >
            Browse Files
          </button>
        )}
      </div>

      {/* Document List & Preview Split */}
      <div className={previewDoc ? 'grid-2' : ''}>
        <div className="card">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px' }}>
            Uploaded Documents ({documents.length})
          </h2>

          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading your documents...</p>
          ) : documents.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
              No documents uploaded yet. Drop a PDF, DOCX, or TXT file above to begin.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    border: `1px solid ${previewDoc?.id === doc.id ? 'var(--primary)' : 'var(--border-color)'}`,
                    borderRadius: '12px',
                    padding: '15px',
                    background: previewDoc?.id === doc.id ? '#f8faff' : '#ffffff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                        <span className="badge badge-blue">{doc.file_type}</span>
                        <span className="badge badge-green">
                          <CheckCircle2 size={12} /> {doc.status}
                        </span>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {formatBytes(doc.file_size_bytes)} • {doc.page_count} page(s) • {doc.word_count} words
                        </span>
                      </div>
                      <h3 style={{ fontSize: '1rem', fontWeight: 700, wordBreak: 'break-word' }}>
                        {doc.original_filename}
                      </h3>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handlePreview(doc.id)}
                        title="Preview extracted text"
                      >
                        <Eye size={14} /> Preview
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(doc)}
                        title="Delete document"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {doc.topics?.length > 0 && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
                      {doc.topics.slice(0, 5).map((t, idx) => (
                        <span key={idx} className="badge badge-purple">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                    <Link to={`/summaries?doc=${doc.id}`} className="btn btn-soft btn-sm">
                      <FileText size={13} /> Generate Summary
                    </Link>
                    <Link to={`/flashcards?doc=${doc.id}`} className="btn btn-soft btn-sm">
                      <Layers size={13} /> Flashcards
                    </Link>
                    <Link to={`/quizzes?doc=${doc.id}`} className="btn btn-soft btn-sm">
                      <CheckSquare size={13} /> Take Quiz
                    </Link>
                    <Link to={`/assistant?doc=${doc.id}`} className="btn btn-soft btn-sm">
                      <MessageSquare size={13} /> Ask AI
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {previewDoc && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', maxHeight: '640px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Extracted Content Preview</h2>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {previewDoc.original_filename}
                </span>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setPreviewDoc(null)}>
                <X size={15} /> Close
              </button>
            </div>
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                background: '#f8fafc',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '16px',
                whiteSpace: 'pre-wrap',
                fontSize: '0.88rem',
                lineHeight: 1.65,
                color: 'var(--text-secondary)',
              }}
            >
              {previewDoc.extracted_text || previewDoc.preview_text}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
