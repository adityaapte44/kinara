import { useState, useEffect, useRef } from 'react'
import ErrorBanner from './ErrorBanner'
import LoadingSpinner from './LoadingSpinner'

const LOADING_MESSAGES = [
  'Parsing your motion…',
  'Generating keyframes…',
  'Calculating easing curves…',
  'Almost there…',
]

export default function PromptBar({ onGenerate, hasGeneration, isLoading }) {
  const [prompt, setPrompt] = useState('')
  const [refine, setRefine] = useState('')
  const [error, setError] = useState('')
  const [loadingMsg, setLoadingMsg] = useState(LOADING_MESSAGES[0])
  const intervalRef = useRef(null)

  // Expose setPrompt to parent via ref if needed
  useEffect(() => {
    if (isLoading) {
      let idx = 0
      intervalRef.current = setInterval(() => {
        idx = (idx + 1) % LOADING_MESSAGES.length
        setLoadingMsg(LOADING_MESSAGES[idx])
      }, 1500)
    } else {
      clearInterval(intervalRef.current)
      setLoadingMsg(LOADING_MESSAGES[0])
    }
    return () => clearInterval(intervalRef.current)
  }, [isLoading])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const trimmedPrompt = prompt.trim()
    if (trimmedPrompt.length < 3) {
      setError('Prompt must be at least 3 characters.')
      return
    }
    try {
      await onGenerate(trimmedPrompt, hasGeneration ? refine.trim() || null : null)
      setRefine('')
    } catch (err) {
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setError('Kinara took too long to respond. Try a shorter or simpler description.')
      } else {
        const detail = err.response?.data?.detail || err.response?.data?.message || 'Generation failed.'
        setError(detail)
      }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            minLength={3}
            maxLength={2000}
            rows={4}
            disabled={isLoading}
            placeholder="Describe a motion… e.g. 'A ball drops from the top and bounces twice before settling'"
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm resize-none focus:outline-none focus:border-indigo-500 transition disabled:opacity-50"
          />
          <span className="absolute bottom-2 right-3 text-xs text-gray-600">
            {prompt.length}/2000
          </span>
        </div>

        {hasGeneration && (
          <input
            type="text"
            value={refine}
            onChange={(e) => setRefine(e.target.value)}
            maxLength={500}
            disabled={isLoading}
            placeholder="Refine: Make it bouncier / add a spin / slow it down…"
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500 transition disabled:opacity-50"
          />
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="flex items-center justify-center gap-2 w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl py-2.5 font-semibold text-sm transition"
        >
          {isLoading ? (
            <>
              <LoadingSpinner size="sm" />
              <span>{hasGeneration ? 'Refining…' : 'Generating…'}</span>
            </>
          ) : hasGeneration ? (
            'Refine'
          ) : (
            'Generate'
          )}
        </button>
      </form>

      {isLoading && (
        <p className="text-xs text-indigo-400 text-center animate-pulse">{loadingMsg}</p>
      )}

      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
    </div>
  )
}
