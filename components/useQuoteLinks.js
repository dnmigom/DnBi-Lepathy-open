import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { extractShareLinks, snapshotFromTarget } from '../lib/shareLink.js'

// 입력칸에 공유 링크를 붙여넣으면 → 링크 글자는 빼고, 그 글/댓글을 불러와 인용 상자로 넣어요.
// onQuote(snapshot): 인용 하나가 준비될 때마다 불러요.
export default function useQuoteLinks(onQuote) {
  const auth = useAuth()
  const [loading, setLoading] = useState(0)
  const [error, setError] = useState(null)

  async function load(t) {
    try {
      return await snapshotFromTarget(auth.client, t)
    } catch (_) {
      return null
    }
  }

  async function resolve(targets) {
    setError(null)
    setLoading((n) => n + targets.length)
    await Promise.all(targets.map(async (t) => {
      const snap = await load(t)
      if (snap) onQuote(snap)
      else setError('링크의 글을 찾지 못했어요. (지워졌거나 주소가 달라요)')
      setLoading((n) => n - 1)
    }))
  }

  /** textarea의 onPaste: (e, 지금 글, 글 바꾸는 함수) */
  function onPaste(e, value, setValue) {
    const pasted = e.clipboardData?.getData('text') || ''
    const { targets, text } = extractShareLinks(pasted)
    if (!targets.length) return
    e.preventDefault()
    const el = e.target
    const start = el.selectionStart ?? value.length
    const end = el.selectionEnd ?? value.length
    const insert = text.trim() ? text : ''
    setValue(value.slice(0, start) + insert + value.slice(end))
    requestAnimationFrame(() => { try { el.setSelectionRange(start + insert.length, start + insert.length) } catch (_) { /* */ } })
    resolve(targets)
  }

  /** 등록할 때: 직접 타자로 친 링크도 인용으로 바꿔요 → { text, quotes } */
  async function takeFromText(value) {
    const { targets, text } = extractShareLinks(value)
    if (!targets.length) return { text: value, quotes: [] }
    const snaps = (await Promise.all(targets.map(load))).filter(Boolean)
    return { text, quotes: snaps }
  }

  return { onPaste, takeFromText, loading: loading > 0, error, clearError: () => setError(null) }
}
