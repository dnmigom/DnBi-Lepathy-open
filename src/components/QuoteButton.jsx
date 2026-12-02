import React from 'react'
import { useApp } from '../context/AppContext.jsx'
import Icon from './Icon.jsx'

// 인용 버튼: 누르면 오늘 날짜의 새 글 작성칸에 인용 상자로 들어가요.
// (다른 글의 댓글로 인용하려면 공유 버튼으로 링크를 복사해서 댓글 입력칸에 붙여넣어요)
export default function QuoteButton({ snapshot, className, label = '인용' }) {
  const app = useApp()
  return (
    <button
      type="button" className={className} onClick={() => app.addQuote(snapshot())}
      title="새 글로 인용" aria-label={label}
    >
      <Icon name="quote" />
    </button>
  )
}
