const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** '2026-11-07' → '2026년 11월 7일 (토)' */
export function formatDateHeading(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${y}년 ${m}월 ${d}일 (${weekday})`
}

// 시간 표시 방식: '24' → 13:05, '12' → 오후 1:05
// 사람마다 설정(내 프로필 → 시간 표시)에서 고르고, App이 화면을 그리기 전에 setClockMode로 알려줘요.
let clockMode = '24'
export function setClockMode(mode) {
  clockMode = mode === '12' ? '12' : '24'
}

function clockOf(d) {
  const h = d.getHours()
  const m = String(d.getMinutes()).padStart(2, '0')
  if (clockMode === '12') return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${m}`
  return `${String(h).padStart(2, '0')}:${m}`
}

/** ISO 시각 → '13:05' 또는 '오후 1:05' (설정에 따라) */
export function formatClock(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return clockOf(d)
}

/** ISO 시각 → '12.2 13:05' (월.일 + 시각, 댓글용) */
export function formatMonthDayClock(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}.${d.getDate()} ${clockOf(d)}`
}

/** 알림 등에서 특정 댓글로 스크롤하기 위한 DOM id (댓글 id는 전체에서 겹치지 않아요) */
export function commentDomId(commentId) {
  return `comment-${commentId}`
}

/** 'n분 전', 'n시간 전', 'n일 전' */
export function timeAgo(iso) {
  const t = Date.parse(iso || '')
  if (!Number.isFinite(t)) return ''
  const min = Math.floor((Date.now() - t) / 60000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}시간 전`
  return `${Math.floor(h / 24)}일 전`
}

/** 검색 결과 등에서 특정 글로 스크롤하기 위한 DOM id */
export function postDomId(date, memberId, postId) {
  return `post-${date}-${memberId}-${postId}`
}
