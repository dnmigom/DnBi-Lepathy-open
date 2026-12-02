import React, { useRef, useState } from 'react'
import QuoteBox from './QuoteBox.jsx'
import AutoGrowTextarea from './AutoGrowTextarea.jsx'
import Icon from './Icon.jsx'
import useQuoteLinks from './useQuoteLinks.js'

// 댓글 입력칸
// 다른 글·댓글의 공유 링크를 붙여넣으면 링크 글자는 빠지고, 입력칸 위에 인용 상자로 붙어요. (✕로 빼기)
export default function CommentForm({ onSubmit }) {
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [quotes, setQuotes] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const fileInputRef = useRef(null)
  const links = useQuoteLinks((snap) => setQuotes((prev) => (prev.some((q) => q.key === snap.key) ? prev : [...prev, snap])))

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

  const canSend = !!(text.trim() || file || quotes.length)

  async function handleSubmit(e) {
    e?.preventDefault()
    if (!canSend || links.loading) return
    setBusy(true)
    setError(null)
    try {
      // 타자로 친 링크도 인용으로
      const taken = await links.takeFromText(text)
      const all = [...quotes]
      taken.quotes.forEach((q) => { if (!all.some((x) => x.key === q.key)) all.push(q) })
      await onSubmit({ text: taken.text.trim(), imageFile: file, quotes: all })
      setText('')
      setQuotes([])
      links.clearError()
      clearFile()
    } catch (err) {
      setError(err.message || '댓글을 남기지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="comment-form" onSubmit={handleSubmit}>
      {quotes.length > 0 && (
        <div className="comment-form-quote">
          {quotes.map((q) => (
            <QuoteBox key={q.key} quote={q} onRemove={() => setQuotes((prev) => prev.filter((x) => x.key !== q.key))} />
          ))}
        </div>
      )}
      {links.loading && <p className="quote-link-status">링크의 글을 불러오는 중…</p>}
      {links.error && <p className="quote-link-status error">{links.error}</p>}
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
          onPaste={(e) => links.onPaste(e, text, setText)}
          onSubmitKey={handleSubmit}
          disabled={busy}
        />
        <label className="attach-btn icon-btn" title="사진 추가" aria-label="사진 추가">
          <Icon name="photo" />
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} hidden />
        </label>
        <button
          className="btn btn-primary icon-btn" type="submit" disabled={busy || links.loading || !canSend}
          title={busy ? '올리는 중...' : '등록'} aria-label="등록" aria-busy={busy}
        >
          <Icon name="submit" />
        </button>
      </div>
      {error && <p className="setup-error">{error}</p>}
    </form>
  )
}
