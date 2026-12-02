// 글·댓글에 쓰는 마크다운 (+ 스포일러)
//
// 줄 단위(블록)
//   # 제목 ~ ###### 제목        > 인용문           - 목록 / * 목록 / + 목록
//   1. 번호 목록                - [ ] 할 일 / - [x] 한 일
//   ```  코드 블록  ```          ---  가로줄          | 표 | 머리 |  (GFM 표)
// 글자 단위(인라인)
//   **굵게** __굵게__   *기울임* _기울임_   ~~취소선~~   `코드`
//   [글자](https://주소)   https://주소 (자동 링크)   \* (기호 그대로 쓰기)
//   [[스포일러]]  ← 이 사이트만의 문법. 검게 가려지고 누르면 드러나요.
//
// 엔터 한 번은 그대로 줄바꿈이에요 (일기처럼 쓰기 편하게).
// HTML은 그대로 글자로 보여요. (화면에 그릴 때 React 요소로만 만들어서 안전해요)
//
// 결과는 나무 모양 데이터예요. 그리는 건 components/RichText.jsx가 해요.

// ───────────────────────── 블록 ─────────────────────────

const RE_FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)\s*$/
const RE_HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const RE_HR = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/
const RE_QUOTE = /^ {0,3}>\s?(.*)$/
const RE_LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const RE_TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/

const isBlank = (l) => /^\s*$/.test(l)
const indentOf = (s) => s.replace(/\t/g, '    ').length

function splitRow(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue }
    if (s[i] === '|') { cells.push(cur.trim()); cur = ''; continue }
    cur += s[i]
  }
  cells.push(cur.trim())
  return cells
}

/** 이 줄이 새 블록의 시작인지 (문단이 여기서 끝나요) */
function startsBlock(line, next) {
  return RE_FENCE.test(line) || RE_HEADING.test(line) || RE_HR.test(line) || RE_QUOTE.test(line)
    || RE_LIST.test(line) || (line.includes('|') && next !== undefined && next.includes('-') && RE_TABLE_SEP.test(next) && next.includes('|'))
}

export function parseBlocks(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let i = 0
  let blankRun = 0
  const flushGap = () => {
    // 빈 줄을 여러 개 넣으면 그만큼 띄워줘요 (문단 사이 기본 간격 = 빈 줄 하나)
    if (blankRun > 1 && out.length) out.push({ t: 'gap', n: blankRun - 1 })
    blankRun = 0
  }

  while (i < lines.length) {
    const line = lines[i]
    if (isBlank(line)) { blankRun++; i++; continue }
    flushGap()

    // 코드 블록
    const fence = RE_FENCE.exec(line)
    if (fence) {
      const mark = fence[1]
      const body = []
      i++
      while (i < lines.length && !(lines[i].trim().startsWith(mark[0].repeat(mark.length)) && lines[i].trim().replace(new RegExp(`^\\${mark[0]}+`), '').trim() === '')) {
        body.push(lines[i]); i++
      }
      i++ // 닫는 ``` (없으면 끝까지)
      out.push({ t: 'code', lang: fence[2] || '', v: body.join('\n') })
      continue
    }

    const h = RE_HEADING.exec(line)
    if (h) { out.push({ t: 'heading', level: h[1].length, c: parseInline(h[2]) }); i++; continue }

    if (RE_HR.test(line)) { out.push({ t: 'hr' }); i++; continue }

    // 인용문: > 로 시작하는 줄들을 모아서 안쪽을 다시 마크다운으로
    if (RE_QUOTE.test(line)) {
      const body = []
      while (i < lines.length && !isBlank(lines[i])) {
        const q = RE_QUOTE.exec(lines[i])
        if (q) body.push(q[1])
        else if (body.length && !startsBlock(lines[i], lines[i + 1])) body.push(lines[i]) // 이어지는 줄
        else break
        i++
      }
      out.push({ t: 'blockquote', c: parseBlocks(body.join('\n')) })
      continue
    }

    // 목록
    if (RE_LIST.test(line)) {
      const res = parseList(lines, i)
      out.push(res.node)
      i = res.next
      continue
    }

    // 표: 머리줄 + 구분줄(---|---)
    if (line.includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = splitRow(line)
      const aligns = splitRow(lines[i + 1]).map((c) => {
        const l = c.startsWith(':'); const r = c.endsWith(':')
        return l && r ? 'center' : r ? 'right' : l ? 'left' : null
      })
      i += 2
      const rows = []
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|')) {
        rows.push(splitRow(lines[i])); i++
      }
      out.push({
        t: 'table',
        aligns,
        head: head.map((c) => parseInline(c)),
        rows: rows.map((r) => head.map((_, k) => parseInline(r[k] || ''))),
      })
      continue
    }

    // 문단: 다음 빈 줄이나 다른 블록이 나올 때까지 (엔터 한 번은 줄바꿈)
    const para = [line]
    i++
    while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i], lines[i + 1])) {
      para.push(lines[i]); i++
    }
    out.push({ t: 'p', c: parseInline(para.join('\n')) })
  }
  return out
}

function parseList(lines, start) {
  const first = RE_LIST.exec(lines[start])
  const baseIndent = indentOf(first[1])
  const ordered = /\d/.test(first[2])
  const items = []
  let i = start
  while (i < lines.length) {
    const line = lines[i]
    if (isBlank(line)) {
      // 빈 줄 다음에도 같은 목록이 이어지면 계속
      const nx = lines[i + 1] !== undefined ? RE_LIST.exec(lines[i + 1]) : null
      if (nx && indentOf(nx[1]) >= baseIndent && /\d/.test(nx[2]) === ordered) { i++; continue }
      break
    }
    const m = RE_LIST.exec(line)
    if (m && indentOf(m[1]) === baseIndent) {
      if (/\d/.test(m[2]) !== ordered) break // 다른 종류의 목록이면 새 목록
      // 이 항목에 속하는 줄들(더 들여쓴 줄 = 하위 목록·이어지는 글)
      const body = [m[3]]
      i++
      while (i < lines.length && !isBlank(lines[i])) {
        const sub = RE_LIST.exec(lines[i])
        if (sub && indentOf(sub[1]) <= baseIndent) break
        if (!sub && indentOf(lines[i].match(/^\s*/)[0]) <= baseIndent && startsBlock(lines[i], lines[i + 1])) break
        body.push(sub ? lines[i].slice(Math.min(indentOf(sub[1]), baseIndent + 2)) : lines[i].trim())
        i++
      }
      let text = body[0]
      let checked = null
      const task = /^\[([ xX])\]\s+(.*)$/.exec(text)
      if (task) { checked = task[1] !== ' '; text = task[2] }
      const restLines = body.slice(1)
      const subStart = restLines.findIndex((l) => RE_LIST.test(l))
      const textLines = subStart === -1 ? restLines : restLines.slice(0, subStart)
      const childLines = subStart === -1 ? [] : restLines.slice(subStart)
      items.push({
        checked,
        c: parseInline([text, ...textLines].join('\n')),
        children: childLines.length ? parseBlocks(childLines.join('\n')) : [],
      })
      continue
    }
    if (m && indentOf(m[1]) < baseIndent) break
    break
  }
  return {
    node: { t: ordered ? 'ol' : 'ul', start: ordered ? parseInt(first[2], 10) : undefined, items },
    next: i,
  }
}

// ───────────────────────── 인라인 ─────────────────────────

// 같은 자리에서 시작하면 앞에 적힌 것이 먼저예요.
const INLINE = new RegExp([
  /\\([\\`*_{}[\]()#+\-.!~>|])/.source, // 1 이스케이프
  /(`+)([\s\S]*?[^`])\2(?!`)/.source, // 2,3 코드
  /\[\[([\s\S]+?)\]\]/.source, // 4 스포일러
  /!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/.source, // 5,6 이미지 → 링크로
  /\[((?:[^[\]]|\[[^\]]*\])+)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/.source, // 7,8 링크
  /<((?:https?:\/\/|mailto:)[^\s>]+)>/.source, // 9 <자동 링크>
  /((?:https?:\/\/)[^\s<]+[^\s<.,:;"')\]!?])/.source, // 10 주소 자동 링크
  /\*\*(?!\s)([\s\S]+?)\*\*/.source, // 11 굵게
  /__(?!\s)([\s\S]+?)__/.source, // 12 굵게
  /~~(?!\s)([\s\S]+?)~~/.source, // 13 취소선
  /\*(?![\s*])([\s\S]*?[^\s*\\])\*/.source, // 14 기울임 (*한 글자*도 되게 아래에서 처리)
  /\*([^\s*])\*/.source, // 15 기울임 한 글자
  /_(?![\s_])([\s\S]*?[^\s_\\])_|_([^\s_])_/.source, // 16,17 기울임
].join('|'))

const isWordChar = (ch) => !!ch && /[A-Za-z0-9가-힣]/.test(ch)

export function safeHref(url) {
  const u = String(url || '').trim()
  if (/^(https?:|mailto:)/i.test(u)) return u
  return null // javascript: 같은 건 링크로 만들지 않아요
}

export function parseInline(text) {
  const out = []
  let rest = String(text || '')
  let buf = ''
  const pushText = (s) => { buf += s }
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = '' } }

  while (rest) {
    const m = INLINE.exec(rest)
    if (!m) { pushText(rest); break }
    const before = rest.slice(0, m.index)
    const prevChar = (before || buf).slice(-1)
    const after = rest.charAt(m.index + m[0].length)

    // _기울임_ / __굵게__ 는 낱말 중간(snake_case 같은 것)에서는 무시
    const underscore = m[12] !== undefined || m[16] !== undefined || m[17] !== undefined
    if (underscore && (isWordChar(prevChar) || isWordChar(after))) {
      pushText(rest.slice(0, m.index + 1))
      rest = rest.slice(m.index + 1)
      continue
    }

    pushText(before)
    let node = null
    if (m[1] !== undefined) pushText(m[1])
    else if (m[2] !== undefined) node = { t: 'code', v: m[3].replace(/^ (.+) $/, '$1') }
    else if (m[4] !== undefined) node = { t: 'spoiler', c: parseInline(m[4]) }
    else if (m[6] !== undefined) node = linkNode(m[5] || m[6], m[6])
    else if (m[8] !== undefined) node = linkNode(m[7], m[8], true)
    else if (m[9] !== undefined) node = linkNode(m[9], m[9])
    else if (m[10] !== undefined) node = linkNode(m[10], m[10])
    else if (m[11] !== undefined) node = { t: 'bold', c: parseInline(m[11]) }
    else if (m[12] !== undefined) node = { t: 'bold', c: parseInline(m[12]) }
    else if (m[13] !== undefined) node = { t: 'strike', c: parseInline(m[13]) }
    else if (m[14] !== undefined) node = { t: 'em', c: parseInline(m[14]) }
    else if (m[15] !== undefined) node = { t: 'em', c: parseInline(m[15]) }
    else if (m[16] !== undefined) node = { t: 'em', c: parseInline(m[16]) }
    else if (m[17] !== undefined) node = { t: 'em', c: parseInline(m[17]) }
    if (node) { flush(); out.push(node) }
    rest = rest.slice(m.index + m[0].length)
  }
  flush()
  return out
}

function linkNode(label, url, labelIsMarkdown = false) {
  const href = safeHref(url)
  const c = labelIsMarkdown ? parseInline(label) : [{ t: 'text', v: label }]
  if (!href) return { t: 'group', c } // 안전하지 않은 주소면 글자만
  return { t: 'link', href, c }
}

// ───────────────────────── 미리보기 ─────────────────────────

export const SPOILER_MASK = '▮▮▮'

/**
 * 알림·검색 결과·목록처럼 글자만 짧게 보여주는 곳용.
 * 스포일러는 ▮▮▮로 가리고, 마크다운 기호는 지워요.
 * 미리보기는 중간에 잘려 있을 수 있어서, 닫히지 않은 [[ 뒤쪽도 가려요 (숨긴 글자가 새지 않게).
 */
export function plainPreview(text) {
  let s = String(text || '').replace(/\[\[[\s\S]*?\]\]/g, SPOILER_MASK)
  const open = s.indexOf('[[')
  if (open >= 0) s = `${s.slice(0, open)}${SPOILER_MASK}`
  return s
    .replace(/^ {0,3}(`{3,}|~{3,}).*$/gm, '') // 코드 블록 울타리
    .replace(/^ {0,3}#{1,6}\s+/gm, '') // 제목 #
    .replace(/^ {0,3}>\s?/gm, '') // 인용문 >
    .replace(/^(\s*)[-*+]\s+\[([ xX])\]\s+/gm, (_, sp, c) => `${sp}${c === ' ' ? '☐' : '☑'} `)
    .replace(/^ {0,3}([-*_])(?:\s*\1){2,}\s*$/gm, '') // 가로줄
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // 이미지
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // 링크 → 글자만
    .replace(/(\*\*|__|~~)(?=\S)([\s\S]*?\S)\1/g, '$2') // 굵게·취소선
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*/g, '$1$2') // *기울임*
    .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1$2') // _기울임_
    .replace(/`+([^`]*)`+/g, '$1') // 코드
    .replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, '$1') // 이스케이프
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** 잘린 미리보기(인용 상자·북마크)에서 닫히지 않은 [[ 가 있으면 닫아줘요 (뒤쪽이 가려진 채로 보이게) */
export function closeCutSpoiler(text) {
  const s = String(text || '')
  return s.lastIndexOf('[[') > s.lastIndexOf(']]') ? `${s}]]` : s
}
