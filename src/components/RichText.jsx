import React, { useState } from 'react'
import { parseBlocks, parseInline } from '../lib/markdown.js'

// 마크다운 + [[스포일러]]를 그려주는 글자 칸. (문법은 lib/markdown.js 맨 위 설명 참고)
// color: 드러난 스포일러 글자 색 (그 글/댓글을 쓴 사람의 테마색). 없으면 주변 테마색을 써요.
// inline: 인용 상자처럼 좁은 곳용. 제목·목록 같은 줄 모양은 빼고 글자 꾸밈만 보여줘요.
export default function RichText({ text, color, inline = false }) {
  if (inline) {
    const flat = String(text || '')
      .replace(/^ {0,3}(`{3,}|~{3,}).*$/gm, '')
      .replace(/^ {0,3}#{1,6}\s+/gm, '')
      .replace(/^ {0,3}>\s?/gm, '')
      .replace(/^ {0,3}([-*_])(?:\s*\1){2,}\s*$/gm, '')
      .replace(/\n{2,}/g, '\n')
      .trim()
    return <>{renderInline(parseInline(flat), color, 'i')}</>
  }
  return <div className="md">{renderBlocks(parseBlocks(text), color, 'b')}</div>
}

function renderBlocks(blocks, color, prefix) {
  return blocks.map((b, i) => {
    const key = `${prefix}-${i}`
    switch (b.t) {
      case 'p': return <p key={key}>{renderInline(b.c, color, key)}</p>
      case 'heading': {
        const Tag = `h${b.level}`
        return <Tag key={key} className={`md-h md-h${b.level}`}>{renderInline(b.c, color, key)}</Tag>
      }
      case 'hr': return <hr key={key} />
      case 'gap': return <div key={key} className="md-gap" style={{ height: `${b.n * 1.6}em` }} aria-hidden="true" />
      case 'code': return <pre key={key} className="md-pre"><code>{b.v}</code></pre>
      case 'blockquote': return <blockquote key={key}>{renderBlocks(b.c, color, key)}</blockquote>
      case 'ul':
      case 'ol': {
        const Tag = b.t
        const isTask = b.items.some((it) => it.checked !== null)
        return (
          <Tag key={key} start={b.t === 'ol' && b.start !== 1 ? b.start : undefined} className={isTask ? 'md-tasks' : undefined}>
            {b.items.map((it, j) => (
              <li key={`${key}-${j}`} className={it.checked !== null ? 'md-task' : undefined}>
                {it.checked !== null && <input type="checkbox" checked={it.checked} readOnly disabled aria-label={it.checked ? '완료' : '할 일'} />}
                {renderInline(it.c, color, `${key}-${j}`)}
                {it.children.length > 0 && renderBlocks(it.children, color, `${key}-${j}c`)}
              </li>
            ))}
          </Tag>
        )
      }
      case 'table':
        return (
          <div key={key} className="md-table-wrap">
            <table>
              <thead>
                <tr>{b.head.map((c, j) => <th key={j} style={b.aligns[j] ? { textAlign: b.aligns[j] } : undefined}>{renderInline(c, color, `${key}-h${j}`)}</th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((r, ri) => (
                  <tr key={ri}>{r.map((c, j) => <td key={j} style={b.aligns[j] ? { textAlign: b.aligns[j] } : undefined}>{renderInline(c, color, `${key}-${ri}-${j}`)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      default: return null
    }
  })
}

function renderInline(nodes, color, prefix) {
  return nodes.map((n, i) => {
    const key = `${prefix}-${i}`
    switch (n.t) {
      case 'text': return <React.Fragment key={key}>{withBreaks(n.v, key)}</React.Fragment>
      case 'bold': return <strong key={key} className="rich-bold">{renderInline(n.c, color, key)}</strong>
      case 'em': return <em key={key}>{renderInline(n.c, color, key)}</em>
      case 'strike': return <del key={key}>{renderInline(n.c, color, key)}</del>
      case 'code': return <code key={key} className="md-code">{n.v}</code>
      case 'group': return <React.Fragment key={key}>{renderInline(n.c, color, key)}</React.Fragment>
      case 'link':
        return (
          <a key={key} href={n.href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}>
            {renderInline(n.c, color, key)}
          </a>
        )
      case 'spoiler': return <Spoiler key={key} color={color}>{renderInline(n.c, color, key)}</Spoiler>
      default: return null
    }
  })
}

// 글자 속 엔터 → 줄바꿈
function withBreaks(s, key) {
  const parts = s.split('\n')
  if (parts.length === 1) return s
  return parts.map((p, i) => (i === 0 ? p : <React.Fragment key={`${key}-br${i}`}><br />{p}</React.Fragment>))
}

function Spoiler({ children, color }) {
  const [shown, setShown] = useState(false)
  function toggle(e) {
    e.stopPropagation() // 인용 상자·북마크 안에서도 이동 대신 스포일러만 열려요
    if (e.target.closest?.('a') && shown) return // 드러난 스포일러 속 링크는 그대로 열려요
    e.preventDefault()
    if (window.getSelection?.()?.toString()) return // 드래그로 글자를 고르는 중이면 그대로
    setShown((v) => !v)
  }
  return (
    <span
      className={`spoiler ${shown ? 'shown' : ''}`}
      style={color ? { '--spoiler-color': color } : undefined}
      role="button" tabIndex={0}
      aria-label={shown ? undefined : '가려진 글자 (눌러서 보기)'}
      aria-pressed={shown}
      title={shown ? '다시 가리기' : '눌러서 보기'}
      onClick={toggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') toggle(e) }}
    >
      <span className="spoiler-inner" aria-hidden={!shown}>{children}</span>
    </span>
  )
}
