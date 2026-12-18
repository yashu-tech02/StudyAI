import React from 'react';

export default function Logo({ size = 36, showText = true }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="StudyAI Logo"
      >
        <defs>
          <linearGradient id="studyai-grad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#studyai-grad)" />
        {/* Graduation Cap */}
        <path
          d="M24 12L9 19.5L24 27L39 19.5L24 12Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
        <path
          d="M15 23.5V30.5C15 33.2 19 35.5 24 35.5C29 35.5 33 33.2 33 30.5V23.5L24 28L15 23.5Z"
          fill="#FFFFFF"
          fillOpacity="0.82"
        />
        {/* Cap tassel */}
        <path d="M36 21V29" stroke="#C4B5FD" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="36" cy="30.5" r="2" fill="#E0E7FF" />
        {/* AI Sparkle Node */}
        <path
          d="M36.5 9.5L37.7 12.3L40.5 13.5L37.7 14.7L36.5 17.5L35.3 14.7L32.5 13.5L35.3 12.3L36.5 9.5Z"
          fill="#FDE68A"
        />
      </svg>
      {showText && (
        <span
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontWeight: 800,
            fontSize: size >= 40 ? '1.45rem' : '1.22rem',
            letterSpacing: '-0.02em',
            background: 'linear-gradient(135deg, #1e40af 0%, #7c3aed 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          StudyAI
        </span>
      )}
    </div>
  );
}
