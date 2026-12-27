// 저장소 안의 파일 구조:
//   config.json                  -> { members: [{ id, displayName, color, ... }], customReactions: [...] }
//   index.json                   -> { "2026-09-13": ["minji", "yohan"], ... }  (날짜별 작성자 인덱스, 조회 속도용)
//   entries/YYYY-MM-DD/{id}.json          -> (예전 방식) 한 사람의 그 날짜 첫 일기. 그대로 읽혀요. postId = 'main'
//   entries/YYYY-MM-DD/{id}.{postId}.json -> (새 방식) 한 사람이 그 날짜에 쓴 일기 여러 개. 스레드로 이어 붙여 보여줘요.
//   images/YYYY-MM-DD/{id}-xxx   -> 댓글에 첨부된 이미지

export const CONFIG_PATH = 'config.json'
export const INDEX_PATH = 'index.json'

export const REACTIONS = [
  { emoji: '👍', label: '따봉' },
  { emoji: '❤️', label: '하트' },
  { emoji: '🍀', label: '네잎클로버' },
  { emoji: '🤗', label: '안아주기' },
  { emoji: '😆', label: '웃김' },
  { emoji: '😢', label: '토닥토닥' },
]

export function todayStr(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const LEGACY_POST_ID = 'main'

export function entryPath(date, memberId, postId = LEGACY_POST_ID) {
  if (!postId || postId === LEGACY_POST_ID) return `entries/${date}/${memberId}.json`
  return `entries/${date}/${memberId}.${postId}.json`
}

export function entryDirPath(date) {
  return `entries/${date}`
}

/** 파일 이름 → { memberId, postId }. 멤버 id에는 '.'이 들어갈 수 없어서 첫 '.'으로 나눠요. */
export function parseEntryFilename(name) {
  if (typeof name !== 'string' || !name.endsWith('.json')) return null
  const stem = name.slice(0, -5)
  const dot = stem.indexOf('.')
  const memberId = dot === -1 ? stem : stem.slice(0, dot)
  const postId = dot === -1 ? LEGACY_POST_ID : stem.slice(dot + 1)
  if (!ID_RE.test(memberId) || !/^[A-Za-z0-9-]{1,60}$/.test(postId)) return null
  return { memberId, postId }
}

/** 시간순으로 정렬되는 글 id (예: 20261107-123015-a1b2) */
export function makePostId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  const rand = Math.random().toString(16).slice(2, 6).padEnd(4, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${rand}`
}

export function imagePath(date, memberId, filename) {
  return `images/${date}/${memberId}-${Date.now()}-${filename}`
}

export function emptyEntry(date, memberId, postId) {
  return {
    date,
    author: memberId,
    postId,
    moodTags: [],
    content: '',
    images: [],
    reactions: {},
    comments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

// ── config.json은 공동 작업자가 직접 수정할 수 있는 '신뢰할 수 없는 입력'으로 취급합니다.
const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/
const ID_RE = /^[a-z0-9가-힣-]{1,40}$/
const IMG_DATA_RE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/

const safeColor = (c, fallback) => (typeof c === 'string' && COLOR_RE.test(c) ? c : fallback)
const safeImg = (u) => (typeof u === 'string' && u.length < 1_500_000 && IMG_DATA_RE.test(u) ? u : null)
const safeText = (t, max = 40) => (typeof t === 'string' ? t.slice(0, max) : '')

export function sanitizeConfig(raw) {
  const cfg = raw && typeof raw === 'object' ? raw : {}
  const members = (Array.isArray(cfg.members) ? cfg.members : [])
    .filter((m) => m && typeof m.id === 'string' && ID_RE.test(m.id))
    .map((m) => ({
      ...m,
      displayName: safeText(m.displayName) || m.id,
      color: safeColor(m.color, '#ff8fb1'),
      bgColor: m.bgColor ? safeColor(m.bgColor, null) : m.bgColor,
      avatar: m.avatar ? safeImg(m.avatar) : m.avatar,
    }))
  const out = { ...cfg, members }
  if (Array.isArray(cfg.customReactions)) {
    out.customReactions = cfg.customReactions
      .filter((r) => r && typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(r.id))
      .map((r) => ({ ...r, name: safeText(r.name), image: r.image ? safeImg(r.image) : r.image, emoji: r.emoji ? safeText(r.emoji, 16) : r.emoji }))
  }
  return out
}

export async function loadConfig(client) {
  const res = await client.getJson(CONFIG_PATH)
  if (!res) return null
  return { ...res, json: sanitizeConfig(res.json) }
}

export async function initConfig(client, firstMember) {
  const config = { members: [firstMember] }
  await client.putJson(CONFIG_PATH, config, { message: '교환 일지 설정 초기화' })
  await client.putJson(INDEX_PATH, {}, { message: '일지 색인 초기화' })
  return config
}

export async function addMember(client, currentConfig, currentSha, newMember) {
  const updated = { ...currentConfig, members: [...currentConfig.members, newMember] }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: `${newMember.displayName} 참여` })
  return updated
}

export async function updateMember(client, currentConfig, currentSha, memberId, patch) {
  const updated = {
    ...currentConfig,
    members: currentConfig.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
  }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: `${memberId} 프로필 수정` })
  return updated
}

export async function removeMember(client, currentConfig, currentSha, memberId) {
  const updated = {
    ...currentConfig,
    members: currentConfig.members.filter((m) => m.id !== memberId),
  }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: `${memberId} 삭제` })
  return updated
}

export async function addCustomReaction(client, currentConfig, currentSha, reaction) {
  const updated = {
    ...currentConfig,
    customReactions: [...(currentConfig.customReactions || []), reaction],
  }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: `커스텀 반응 추가: ${reaction.name}` })
  return updated
}

/** 반응 선택창의 그룹·순서 저장: layout = [[key, ...], [key, ...]] */
export async function saveReactionLayout(client, currentConfig, currentSha, layout) {
  const updated = { ...currentConfig, reactionLayout: layout }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: '반응 그룹·순서 변경' })
  return updated
}

export async function removeCustomReaction(client, currentConfig, currentSha, reactionId) {
  const updated = {
    ...currentConfig,
    customReactions: (currentConfig.customReactions || []).filter((r) => r.id !== reactionId),
  }
  await client.putJson(CONFIG_PATH, updated, { sha: currentSha, message: '커스텀 반응 삭제' })
  return updated
}

export async function loadIndex(client) {
  const res = await client.getJson(INDEX_PATH)
  if (!res) return { json: {}, sha: undefined }
  return res
}

async function markIndexed(client, date, memberId) {
  // 낙관적으로 갱신하되, sha 충돌이 나면 한 번 다시 읽어서 재시도합니다.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { json, sha } = await loadIndex(client)
    const authors = new Set(json[date] || [])
    if (authors.has(memberId)) return
    authors.add(memberId)
    const updated = { ...json, [date]: Array.from(authors).sort() }
    try {
      await client.putJson(INDEX_PATH, updated, { sha, message: `색인 갱신 ${date}` })
      return
    } catch (e) {
      if (e.status === 409 || e.status === 422) continue // sha 충돌, 재시도
      throw e
    }
  }
}

async function unmarkIndexed(client, date, memberId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { json, sha } = await loadIndex(client)
    const authors = (json[date] || []).filter((id) => id !== memberId)
    const updated = { ...json }
    if (authors.length === 0) delete updated[date]
    else updated[date] = authors
    try {
      await client.putJson(INDEX_PATH, updated, { sha, message: `색인 갱신 ${date}` })
      return
    } catch (e) {
      if (e.status === 409 || e.status === 422) continue
      throw e
    }
  }
}

/** 글이 먼저 쓴 순서대로 오도록 정렬 */
function byCreatedAt(a, b) {
  const ta = a.json?.createdAt || ''
  const tb = b.json?.createdAt || ''
  if (ta !== tb) return ta < tb ? -1 : 1
  return a.postId < b.postId ? -1 : 1
}

/**
 * 그 날짜의 글 목록을 불러옵니다. memberId를 주면 그 사람 글만.
 * 반환: [{ memberId, postId, json, sha }] (먼저 쓴 글이 앞)
 */
// 같은 날짜를 다시 열면 바로 보여주려고 마지막으로 받은 결과를 기억해 둬요 (새로고침하면 비워져요)
const dayCache = new Map()
const dayKey = (date, memberId) => `${date}|${memberId || ''}`

/** 글 하나가 바뀌었을 때(댓글·반응·수정) 기억해 둔 목록에도 반영 */
export function rememberPost(date, memberId, postId, json, sha) {
  for (const [key, list] of dayCache) {
    if (!key.startsWith(`${date}|`)) continue
    const i = list.findIndex((p) => p.memberId === memberId && p.postId === postId)
    if (i >= 0 && list[i].sha !== sha) dayCache.set(key, list.map((p, k) => (k === i ? { ...p, json, sha } : p)))
  }
}

/** 글이 새로 생기거나 지워졌을 때: 그 날짜의 기억을 지워서 다음엔 새로 받게 */
export function forgetDay(date) {
  for (const key of [...dayCache.keys()]) if (key.startsWith(`${date}|`)) dayCache.delete(key)
}

/** 이 날짜를 마지막으로 불러온 결과 (없으면 undefined) — 화면에 먼저 보여주고 뒤에서 새로 받아요 */
export function cachedPosts(date, memberId = null) {
  return dayCache.get(dayKey(date, memberId))
}

/**
 * 그 날짜의 글 전부.
 * 1) GraphQL로 폴더 안 파일 내용을 요청 한 번에 받아요. (글이 10개여도 요청 1번)
 * 2) 그게 안 되면 예전 방식: 폴더 목록 1번 + 글마다 1번씩 (동시에 4개까지만)
 */
const inflight = new Map()
export function listPosts(client, date, memberId = null) {
  // 같은 날짜를 동시에 여러 번 부르면(화면 여러 곳) 요청은 한 번만
  const key = dayKey(date, memberId)
  if (inflight.has(key)) return inflight.get(key)
  const p = loadDay(client, date, memberId).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

async function loadDay(client, date, memberId) {
  let list
  try {
    list = await listPostsFast(client, date, memberId)
  } catch (_) {
    list = await listPostsSlow(client, date, memberId)
  }
  const sorted = list.filter(Boolean).sort(byCreatedAt)
  dayCache.set(dayKey(date, memberId), sorted)
  if (memberId) {
    // 개인 페이지에서 받은 결과로 전체 캐시를 덮지는 않아요
  } else {
    // 전체를 받았으면 사람별 캐시도 같이 채워줘요
    const byMember = new Map()
    for (const p of sorted) byMember.set(p.memberId, [...(byMember.get(p.memberId) || []), p])
    for (const [m, ps] of byMember) dayCache.set(dayKey(date, m), ps)
  }
  return sorted
}

async function listPostsFast(client, date, memberId) {
  if (!client.listJsonFiles) throw new Error('no graphql')
  const files = await client.listJsonFiles(entryDirPath(date))
  return Promise.all(files.map(async (f) => {
    const t = parseEntryFilename(f.name)
    if (!t || (memberId && t.memberId !== memberId)) return null
    if (f.json !== undefined) return { ...t, json: f.json, sha: f.sha }
    const res = await client.getJson(entryPath(date, t.memberId, t.postId)) // 너무 큰 파일만 따로
    return res ? { ...t, json: res.json, sha: res.sha } : null
  }))
}

async function listPostsSlow(client, date, memberId) {
  const files = await client.listDir(entryDirPath(date))
  const targets = files
    .filter((f) => f.type === 'file')
    .map((f) => parseEntryFilename(f.name))
    .filter((p) => p && (!memberId || p.memberId === memberId))
  return mapLimit(targets, 4, async (t) => {
    const res = await client.getJson(entryPath(date, t.memberId, t.postId))
    return res ? { ...t, json: res.json, sha: res.sha } : null
  })
}

/** 한꺼번에 너무 많이 요청하지 않도록 limit개씩만 동시에 */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let i = 0
  const worker = async () => {
    while (i < items.length) {
      const k = i++
      out[k] = await fn(items[k])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

export async function saveEntry(client, date, memberId, postId, entryData, sha) {
  const payload = { ...entryData, postId, updatedAt: new Date().toISOString() }
  const result = await client.putJson(entryPath(date, memberId, postId), payload, {
    sha,
    message: `${memberId}의 ${date} 일기`,
  })
  await markIndexed(client, date, memberId)
  return { entry: payload, sha: result?.content?.sha }
}

/** keepIndexed: 그 날 이 사람의 다른 글이 아직 남아 있으면 true (캘린더 점을 지우지 않음) */
export async function deleteEntry(client, date, memberId, postId, sha, { keepIndexed = false } = {}) {
  await client.deleteFile(entryPath(date, memberId, postId), sha, { message: `${memberId}의 ${date} 일기 삭제` })
  if (!keepIndexed) await unmarkIndexed(client, date, memberId)
}

export async function listDatesForMember(client, memberId) {
  const { json } = await loadIndex(client)
  return Object.keys(json)
    .filter((date) => (json[date] || []).includes(memberId))
    .sort((a, b) => (a < b ? 1 : -1)) // 최신순
}

export function toggleReaction(entry, emoji, memberId) {
  const current = entry.reactions?.[emoji] || []
  const has = current.includes(memberId)
  const nextList = has ? current.filter((id) => id !== memberId) : [...current, memberId]
  const reactions = { ...entry.reactions, [emoji]: nextList }
  if (nextList.length === 0) delete reactions[emoji]
  return { ...entry, reactions }
}

export function withNewComment(entry, comment) {
  return { ...entry, comments: [...(entry.comments || []), comment] }
}

export function withEditedComment(entry, commentId, text) {
  return {
    ...entry,
    comments: (entry.comments || []).map((c) => (
      c.id === commentId ? { ...c, text, editedAt: new Date().toISOString() } : c
    )),
  }
}

export function withoutComment(entry, commentId) {
  return {
    ...entry,
    comments: (entry.comments || []).filter((c) => c.id !== commentId),
  }
}

export function makeCommentId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID()
  return `c-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
