// 글·댓글마다 붙는 공유 링크
//   글:   https://사이트주소/#/p/2026-11-07/bibi/main
//   댓글: https://사이트주소/#/c/2026-11-07/bibi/main/댓글id
// - 공유 버튼을 누르면 이 링크가 복사돼요.
// - 링크로 사이트를 열면 그 글/댓글로 바로 이동해요.
// - 글이나 댓글 입력칸에 이 링크를 붙여넣으면 링크 글자는 빠지고 인용 상자로 바뀌어요.
import { entryPath } from './dataModel.js'
import { makeSnapshot, targetKey } from './userState.js'

const SEG = '([^\\s/#?]+)'
const LINK_SRC = `https?:\\/\\/[^\\s#]*#\\/(p|c)\\/(\\d{4}-\\d{2}-\\d{2})\\/${SEG}\\/([A-Za-z0-9-]+)(?:\\/([A-Za-z0-9_-]+))?`

function dec(s) {
  try { return decodeURIComponent(s) } catch (_) { return s }
}

function toTarget(kind, date, memberId, postId, commentId) {
  if (kind === 'c' && !commentId) return null
  return {
    type: kind === 'c' ? 'comment' : 'post',
    date, memberId: dec(memberId), postId,
    ...(kind === 'c' ? { commentId } : {}),
  }
}

/** 글/댓글 → 공유 링크 */
export function shareUrl(t) {
  const base = `${window.location.origin}${window.location.pathname}`
  const tail = [t.date, encodeURIComponent(t.memberId), t.postId, ...(t.type === 'comment' ? [t.commentId] : [])].join('/')
  return `${base}#/${t.type === 'comment' ? 'c' : 'p'}/${tail}`
}

/** 주소창의 #/p/… → 이동할 곳 (아니면 null) */
export function targetFromHash(hash) {
  const m = /^#\/(p|c)\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([A-Za-z0-9-]+)(?:\/([A-Za-z0-9_-]+))?\/?$/.exec(hash || '')
  return m ? toTarget(m[1], m[2], m[3], m[4], m[5]) : null
}

/** 글 속의 공유 링크를 찾아서 { targets: [...], text: 링크를 뺀 글 } */
export function extractShareLinks(text) {
  const targets = []
  const re = new RegExp(LINK_SRC, 'g')
  const rest = String(text || '').replace(re, (all, kind, date, memberId, postId, commentId) => {
    const t = toTarget(kind, date, memberId, postId, commentId)
    if (!t) return all
    if (!targets.some((x) => targetKey(x) === targetKey(t))) targets.push(t)
    return ''
  })
  if (!targets.length) return { targets, text: String(text || '') }
  // 링크가 빠진 자리의 남는 공백 정리
  const cleaned = rest.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
  return { targets, text: cleaned }
}

/** 링크가 가리키는 글/댓글을 불러와서 인용 상자용 요약으로 (없어졌으면 null) */
export async function snapshotFromTarget(client, t) {
  const res = await client.getJson(entryPath(t.date, t.memberId, t.postId))
  const entry = res?.json
  if (!entry) return null
  if (t.type === 'comment') {
    const comment = (entry.comments || []).find((c) => c.id === t.commentId)
    if (!comment) return null
    const snap = makeSnapshot({ type: 'comment', date: t.date, memberId: t.memberId, postId: t.postId, comment })
    return { ...snap, key: targetKey(snap) }
  }
  const snap = makeSnapshot({ type: 'post', date: t.date, memberId: t.memberId, postId: t.postId, entry })
  return { ...snap, key: targetKey(snap) }
}

/** 글/댓글 링크를 복사하고, 보여줄 안내 글을 돌려줘요 */
export async function copyLink(target) {
  const ok = await copyText(shareUrl(target))
  return ok ? '링크를 복사했어요' : '복사하지 못했어요'
}

/** 클립보드에 복사 (안 되는 브라우저는 예전 방식으로) */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (_) {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch (_e) { ok = false }
    document.body.removeChild(ta)
    return ok
  }
}
