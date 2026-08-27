export default function EmptyState({ message, ctaLabel, onCta }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-6 text-center">
      {/* Simple SVG: keyframe dots on a line */}
      <svg width="120" height="48" viewBox="0 0 120 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="8" y1="24" x2="112" y2="24" stroke="#374151" strokeWidth="2" strokeLinecap="round" />
        <circle cx="24" cy="24" r="6" fill="#4F46E5" />
        <circle cx="52" cy="24" r="6" fill="#6366F1" opacity="0.7" />
        <circle cx="80" cy="24" r="6" fill="#818CF8" opacity="0.5" />
        <circle cx="104" cy="24" r="6" fill="#A5B4FC" opacity="0.3" />
      </svg>
      <p className="text-gray-400 text-base">{message}</p>
      {ctaLabel && onCta && (
        <button
          onClick={onCta}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg font-medium transition text-sm"
        >
          {ctaLabel}
        </button>
      )}
    </div>
  )
}
