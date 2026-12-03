import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

// 글·댓글 맨 오른쪽의 '…' 버튼. 누르면 아래로 아이콘 버튼들이 세로로 펼쳐져요.
// 넣을 버튼이 하나뿐이면 '…' 대신 그 버튼 하나만 보여줘요.
// items: [{ key, icon, label, onClick, danger, disabled }]
//   onClick이 글자를 돌려주면(예: '링크를 복사했어요') 버튼 옆에 잠깐 말풍선으로 보여줘요.
export default function MoreMenu({ items, className = '', label = '더보기' }) {
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const wrapRef = useRef(null)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const visible = items.filter(Boolean)
  if (!visible.length) return null

  async function pick(it) {
    setOpen(false)
    const msg = await it.onClick?.()
    if (typeof msg === 'string' && msg) {
      setToast(msg)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setToast(null), 1600)
    }
  }

  // 메뉴에 넣을 게 하나뿐이면(남의 글·댓글: 링크 복사만) '…' 없이 그 버튼만 바로 보여줘요
  if (visible.length === 1) {
    const it = visible[0]
    return (
      <span className={`more-menu single ${className}`} ref={wrapRef}>
        <button
          type="button" className="more-menu-btn"
          onClick={(e) => { e.stopPropagation(); pick(it) }}
          disabled={it.disabled} title={it.label} aria-label={it.label}
        >
          <Icon name={it.icon} />
        </button>
        {toast && <span className="share-toast more-menu-toast" role="status">{toast}</span>}
      </span>
    )
  }

  return (
    <span className={`more-menu ${className}`} ref={wrapRef}>
      <button
        type="button" className={`more-menu-btn ${open ? 'open' : ''}`}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v) }}
        title={label} aria-label={label} aria-haspopup="menu" aria-expanded={open}
      >
        <Icon name="more" />
      </button>
      {open && (
        <span className="more-menu-pop" role="menu">
          {visible.map((it) => (
            <button
              key={it.key} type="button" role="menuitem"
              className={`more-menu-item ${it.danger ? 'danger' : ''}`}
              onClick={(e) => { e.stopPropagation(); pick(it) }}
              disabled={it.disabled} title={it.label} aria-label={it.label}
            >
              <Icon name={it.icon} />
            </button>
          ))}
        </span>
      )}
      {toast && <span className="share-toast more-menu-toast" role="status">{toast}</span>}
    </span>
  )
}
