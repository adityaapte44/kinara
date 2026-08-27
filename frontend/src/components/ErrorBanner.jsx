import { useEffect } from 'react'

export default function ErrorBanner({ message, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 6000)
    return () => clearTimeout(timer)
  }, [onDismiss])

  return (
    <div className="flex items-start gap-3 bg-red-900/50 border border-red-700 text-red-200 rounded-lg px-4 py-3 text-sm">
      <span className="flex-1">{message}</span>
      <button
        onClick={onDismiss}
        className="text-red-400 hover:text-red-200 transition text-lg leading-none mt-0.5"
        aria-label="Dismiss"
      >
        &times;
      </button>
    </div>
  )
}
