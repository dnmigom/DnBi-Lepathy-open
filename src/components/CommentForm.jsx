import React, { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import QuoteBox from './QuoteBox.jsx'
import AutoGrowTextarea from './AutoGrowTextarea.jsx'
import Icon from './Icon.jsx'

// focusTick이 바뀌면 입력칸으로 스크롤하고 커서를 넣어요 ('댓글로 인용'을 눌렀을 때)
export default function CommentForm({ onSubmit, focusTick = 0 }) {
  const app = useApp()
  const quote = app?.commentQuote || null
  const formRef = useRef(null)
  useEffect(() => {
    if (!focusTick) return
    const form = formRef.current
    form?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    form?.querySelector('textarea')?.focus({ preventScroll: true })
  }, [focusTick])
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const fileInputRef = useRef(null)

  function handleFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  function clearFile() {
    setFile(null)
    setPreview(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(e) {
    e?.preventDefault()
    if (!text.trim() && !file && !quote) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ text: text.trim(), imageFile: file, quote })
      app?.clearCommentQuote()
      setText('')
      clearFile()
    } catch (err) {
      setError(err.message || '댓글을 남기지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="comment-form" onSubmit={handleSubmit} ref={formRef}>
      {/* '댓글로 인용'을 고른 게 있으면 입력칸 위에 붙어요 (✕로 빼기) */}
      {quote && (
        <div className="comment-form-quote">
          <QuoteBox quote={quote} onRemove={() => app.clearCommentQuote()} />
        </div>
      )}
      {preview && (
        <div className="comment-form-preview">
          <img src={preview} alt="첨부 미리보기" />
          <button type="button" className="remove-preview" onClick={clearFile}>✕</button>
        </div>
      )}
      <div className="comment-form-row">
        <AutoGrowTextarea
          className="comment-form-textarea"
          placeholder="댓글 작성하기"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onSubmitKey={handleSubmit}
          disabled={busy}
        />
        <label className="attach-btn icon-btn" title="사진 추가" aria-label="사진 추가">
          <Icon name="photo" />
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} hidden />
        </label>
        <button
          className="btn btn-primary icon-btn" type="submit" disabled={busy || (!text.trim() && !file && !quote)}
          title={busy ? '올리는 중...' : '등록'} aria-label="등록" aria-busy={busy}
        >
          <Icon name="submit" />
        </button>
      </div>
      {error && <p className="setup-error">{error}</p>}
    </form>
  )
}
