import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../lib/errors'

const LOADING_TEXTS = ['PARSING...', 'GENERATING...', 'EASING...']

const EXAMPLES = [
  'A ball bounces twice then rolls away.',
  'Camera slowly dollies forward.',
  'Object spins 360° and lands.',
  'Three items cascade into frame.',
]

export default function PromptPanel({
  onGenerate,
  hasGeneration,
  isLoading,
  projectName,
  onProjectNameChange,
  saveStatus,
  demoGenerationsLeft,
  isGuest,
  scene,
  notice,
}) {
  const [prompt, setPrompt] = useState('')
  const [refine, setRefine] = useState('')
  const [error, setError] = useState('')
  const [loadingTextIdx, setLoadingTextIdx] = useState(0)
  const [showExamples, setShowExamples] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(projectName || '')
  const intervalRef = useRef(null)
  const isRefining = hasGeneration && refine.trim().length > 0
  const canSubmit = isRefining || prompt.trim().length >= 3

  useEffect(() => { setNameDraft(projectName || '') }, [projectName])

  useEffect(() => {
    if (isLoading) {
      intervalRef.current = setInterval(() => {
        setLoadingTextIdx(i => (i + 1) % LOADING_TEXTS.length)
      }, 1500)
    } else {
      clearInterval(intervalRef.current)
      setLoadingTextIdx(0)
    }
    return () => clearInterval(intervalRef.current)
  }, [isLoading])

  // Allow pre-filling prompt from parent
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const pre = params.get('prompt')
    if (pre && !prompt) setPrompt(pre)
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!canSubmit) { setError('Prompt must be at least 3 characters.'); return }
    // A reopened project has no prompt text, so refine from its scene description
    const typed = prompt.trim()
    const trimmed = typed.length >= 3 ? typed : `Animation: ${scene || 'untitled'}`.slice(0, 2000)
    try {
      await onGenerate(trimmed, isRefining ? refine.trim() : null)
      setRefine('')
    } catch (err) {
      setError(errorMessage(err, 'Generation failed.'))
    }
  }

  function saveStatusDot() {
    if (saveStatus === 'Saved') return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
        <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }} />
        Saved
      </span>
    )
    return saveStatus
  }

  return (
    <div style={{
      width: '320px',
      flexShrink: 0,
      background: 'var(--gray-900)',
      borderRight: '1px solid rgba(255,255,255,0.08)',
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      overflow: 'hidden',
    }}>
      {/* Top bar */}
      <div style={{
        height: '48px',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        flexShrink: 0,
      }}>
        {editingName ? (
          <input
            autoFocus
            value={nameDraft}
            maxLength={100}
            onChange={e => setNameDraft(e.target.value)}
            onBlur={() => {
              setEditingName(false)
              if (nameDraft.trim()) onProjectNameChange?.(nameDraft.trim())
            }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '13px',
              color: 'var(--white)',
              background: 'transparent',
              border: 'none',
              borderBottom: '1px solid var(--white)',
              outline: 'none',
              width: '160px',
              paddingBottom: '2px',
            }}
          />
        ) : (
          <span
            data-hover
            onClick={() => setEditingName(true)}
            style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '13px',
              color: 'var(--white)',
              cursor: 'default',
              maxWidth: '180px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {nameDraft || 'Untitled'}
          </span>
        )}
        <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', flexShrink: 0 }}>
          {saveStatusDot()}
        </span>
      </div>

      {/* Prompt area */}
      <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' }}>
          {/* Prompt label */}
          <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)' }}>
            Prompt
          </span>
          <div style={{ position: 'relative' }}>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              disabled={isLoading}
              maxLength={2000}
              placeholder="Describe what should move..."
              rows={5}
              style={{
                fontFamily: "'DM Mono', monospace",
                fontSize: '13px',
                color: 'var(--white)',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                width: '100%',
                resize: 'none',
                lineHeight: 1.6,
                opacity: isLoading ? 0.5 : 1,
              }}
            />
            <span style={{
              position: 'absolute',
              bottom: '0',
              right: '0',
              fontFamily: "'DM Mono', monospace",
              fontSize: '10px',
              color: prompt.length > 0 ? 'var(--gray-500)' : 'var(--gray-700)',
            }}>
              {prompt.length} / 2000
            </span>
          </div>

          {/* Refine (after first generation) */}
          {hasGeneration && (
            <>
              <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '4px 0' }} />
              <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)' }}>
                Refine
              </span>
              <textarea
                value={refine}
                onChange={e => setRefine(e.target.value)}
                disabled={isLoading}
                maxLength={500}
                placeholder="Make it faster, add a spin..."
                rows={3}
                style={{
                  fontFamily: "'DM Mono', monospace",
                  fontSize: '13px',
                  color: 'var(--white)',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  width: '100%',
                  resize: 'none',
                  lineHeight: 1.6,
                  opacity: isLoading ? 0.5 : 1,
                }}
              />
            </>
          )}

          {/* Examples */}
          <div>
            <button
              type="button"
              data-hover
              onClick={() => setShowExamples(s => !s)}
              style={{
                fontFamily: "'DM Mono', monospace",
                fontSize: '9px',
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                color: 'var(--gray-500)',
                background: 'none',
                border: 'none',
                padding: 0,
                transition: 'color 150ms',
              }}
              onMouseEnter={e => e.target.style.color = 'var(--gray-300)'}
              onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
            >
              Examples {showExamples ? '↑' : '↓'}
            </button>
            {showExamples && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {EXAMPLES.map(ex => (
                  <button
                    key={ex}
                    type="button"
                    data-hover
                    onClick={() => { setPrompt(ex); setShowExamples(false) }}
                    style={{
                      fontFamily: "'DM Mono', monospace",
                      fontSize: '12px',
                      color: 'var(--gray-500)',
                      background: 'none',
                      border: 'none',
                      padding: '4px 0',
                      textAlign: 'left',
                      transition: 'color 150ms',
                    }}
                    onMouseEnter={e => e.target.style.color = 'var(--white)'}
                    onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Error */}
          {(error || notice) && (
            <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#FF6B6B', lineHeight: 1.4 }}>
              {error || notice}
            </p>
          )}
        </div>

        {/* Generate button */}
        <div style={{ flexShrink: 0, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button
            type="submit"
            disabled={isLoading || !canSubmit}
            style={{
              width: '100%',
              height: '56px',
              fontFamily: "'DM Mono', monospace",
              fontSize: '12px',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: isLoading ? 'var(--gray-300)' : 'var(--black)',
              background: isLoading ? 'var(--gray-700)' : (canSubmit ? 'var(--accent)' : 'var(--gray-700)'),
              border: 'none',
              opacity: canSubmit || isLoading ? 1 : 0.4,
              transition: 'background 200ms, opacity 200ms',
              cursor: isLoading || !canSubmit ? 'not-allowed' : 'default',
            }}
          >
            {isLoading
              ? LOADING_TEXTS[loadingTextIdx]
              : isRefining ? 'Refine →' : 'Generate →'
            }
          </button>

          {/* Demo banner */}
          {isGuest && (
            <div style={{
              padding: '8px 20px',
              fontFamily: "'DM Mono', monospace",
              fontSize: '10px',
              color: 'var(--gray-500)',
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}>
              Demo mode —{' '}
              <span style={{ color: 'var(--white)' }}>{demoGenerationsLeft ?? 2}</span>
              {' '}generations left.{' '}
              <Link to="/register" style={{ color: 'var(--accent)' }}>Sign up free →</Link>
            </div>
          )}
        </div>
      </form>
    </div>
  )
}
