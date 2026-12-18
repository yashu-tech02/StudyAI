import React from 'react';
import { Info } from 'lucide-react';

export default function DemoBanner({ isDemo, contextLabel = 'This content' }) {
  if (!isDemo) return null;
  return (
    <div className="alert alert-warning" style={{ marginBottom: '16px' }}>
      <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
      <div style={{ fontSize: '0.86rem' }}>
        <strong>Demo Mode Active:</strong> {contextLabel} was generated using StudyAI&apos;s built-in text processor from your uploaded material because no OpenAI or Gemini API key is configured in <code>.env</code>. Add an API key in <code>.env</code> and restart the backend for full LLM generation.
      </div>
    </div>
  );
}
