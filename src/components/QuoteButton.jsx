import React, { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import Icon from './Icon.jsx'

// 인용 버튼: 누르면 '새 텔레파시로' / '댓글로' 중에서 골라요.
//  - 새 텔레파시로: 오늘 날짜의 새 글 작성칸에 인용 상자로 들어가요.
//  - 댓글로: 댓글 입력칸 위에 인용 상자가 붙어요. (onComment: 이 글의 댓글 입력칸을 열어주는 함수)
// className: 글(icon-btn) / 댓글(comment-action-btn) 버튼 모양
export default function QuoteButton({ snapshot, onComment, className, label = '인용' }) {
  const app = useApp()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', outside)
    document.addEventListener('touchstart', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('touchstart', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <span className="quote-btn-wrap" ref={wrapRef}>
      <button
        type="button" className={className} onClick={() => setOpen((v) => !v)}
        title="인용" aria-label={label} aria-haspopup="menu" aria-expanded={open}
      >
        <Icon name="quote" />
      </button>
      {open && (
        <span className="quote-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); app.addQuote(snapshot()) }}>
            새 텔레파시로 인용
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); app.setCommentQuote(snapshot()); onComment?.() }}>
            댓글로 인용
          </button>
        </span>
      )}
    </span>
  )
}
