import React, { useEffect, useRef, useState } from 'react'
import { copyText, shareUrl } from '../lib/shareLink.js'
import Icon from './Icon.jsx'

// 공유 버튼 (아이콘만): 누르면 이 글/댓글의 링크가 복사돼요.
// 복사한 링크를 다른 글이나 댓글 입력칸에 붙여넣으면 인용 상자로 바뀌어요.
export default function ShareButton({ target, className = '' }) {
  const [msg, setMsg] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function share(e) {
    e.stopPropagation()
    const ok = await copyText(shareUrl(target))
    setMsg(ok ? '링크를 복사했어요' : '복사하지 못했어요')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(null), 1600)
  }

  return (
    <span className="share-btn-wrap">
      <button
        type="button" className={`share-btn ${className}`} onClick={share}
        title="링크 복사 (붙여넣으면 인용돼요)" aria-label="공유 링크 복사"
      >
        <Icon name="share" />
      </button>
      {msg && <span className="share-toast" role="status">{msg}</span>}
    </span>
  )
}
