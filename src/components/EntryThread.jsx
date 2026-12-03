import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { todayStr } from '../lib/dataModel.js'
import { useFoldState } from '../lib/foldState.js'
import { DEFAULT_REPLIES_OPEN, DIARY_WORD, THREAD_NEWEST_FIRST } from '../config.js'
import { memberThemeStyle } from '../lib/theme.js'
import { formatClock } from '../lib/format.js'
import Avatar from './Avatar.jsx'
import AuthorLine from './AuthorLine.jsx'
import EntryCard from './EntryCard.jsx'
import EntryEditor from './EntryEditor.jsx'
import Icon from './Icon.jsx'

// 일기 하나 = 하얀 상자 하나. 각 일기 아래에 '타래'(하위 일기, parentId로 연결)를 이어 달 수 있어요.
// 타래는 그 일기의 상자 안에 한 묶음으로 붙고, 따로 접고 펼칠 수 있어요.
// (위 일기의 댓글은 위 일기에 붙어 있어서 타래를 접어도 영향 없어요)

/** 글 목록 → [{ root, replies }] (위 일기가 지워진 타래는 혼자 상자가 돼요) */
export function groupIntoBoxes(posts) {
  const ids = new Set(posts.map((p) => `${p.memberId}:${p.postId}`))
  const roots = posts.filter((p) => !p.json.parentId || !ids.has(`${p.memberId}:${p.json.parentId}`))
  return roots.map((root) => ({
    root,
    replies: posts
      .filter((p) => p.memberId === root.memberId && p.json.parentId === root.postId && p.postId !== root.postId)
      .sort((a, b) => ((a.json.createdAt || '') < (b.json.createdAt || '') ? -1 : 1)),
  }))
}

/** 상자의 마지막 활동 시각: 첫 글과 타래 중 가장 최근 것 (타래가 새로 달리면 맨 위로 올라가요) */
export function lastActivity(box) {
  return [box.root, ...box.replies].reduce((max, p) => ((p.json.createdAt || '') > max ? p.json.createdAt : max), '')
}

// 한 사람이 한 날짜에 쓴 일기들 (태그 모아보기에서 써요)
// allowCompose=false면 새 글·타래 쓰기를 숨겨요.
export default function EntryThread({
  member, date, posts, showDate = false, allowCompose = true, onAdded, onRemoved,
}) {
  const auth = useAuth()
  const isMine = auth.currentMember?.id === member.id && allowCompose
  const withMember = posts.map((p) => ({ memberId: member.id, ...p }))
  const boxes = groupIntoBoxes(withMember)
  const ordered = THREAD_NEWEST_FIRST ? [...boxes].reverse() : boxes

  if (posts.length === 0 && !isMine) {
    return (
      <div className="card empty-slot member-theme" style={memberThemeStyle(member)}>
        <Avatar member={member} />
        <p>{member.displayName}님이 아직 이 날의 {DIARY_WORD}를 쓰지 않았어요.</p>
      </div>
    )
  }

  return (
    <div className="day-posts">
      {ordered.map(({ root, replies }) => (
        <PostBox
          key={root.postId}
          member={member}
          date={date}
          showDate={showDate}
          root={root}
          replies={replies}
          canReply={isMine}
          totalPosts={posts.length}
          onAdded={onAdded}
          onRemoved={onRemoved}
        />
      ))}
    </div>
  )
}

// 새 일기 작성 상자
export function ComposerBox({ member, date, onAdded, onCancel }) {
  return (
    <section className="card post-box member-theme" style={memberThemeStyle(member)}>
      <header className="entry-card-header">
        <AuthorLine member={member} />
      </header>
      <EntryEditor
        date={date}
        memberId={member.id}
        initialEntry={null}
        initialSha={undefined}
        onSaved={(entry, sha, postId) => onAdded?.({ memberId: member.id, postId, json: entry, sha })}
        onCancel={onCancel}
      />
    </section>
  )
}

// 일기 하나 = 하얀 상자 하나. 아래에 타래가 한 묶음으로 붙어요.
export function PostBox({ member, date, showDate, root, replies, canReply, totalPosts, onAdded, onRemoved }) {
  const auth = useAuth()
  const [replying, setReplying] = useState(false)
  const foldKey = `${auth.session?.owner}/${auth.session?.repo}:${date}:${member.id}:${root.postId}:replies`
  const [open, toggle, setOpen] = useFoldState(foldKey, DEFAULT_REPLIES_OPEN)
  const app = useApp()
  const [actionsSlot, setActionsSlot] = useState(null) // 상자 오른쪽 위 버튼 자리

  // 알림·검색 등으로 이 상자의 타래 글로 이동해 오면 타래를 펼쳐요.
  const focus = app?.focus
  useEffect(() => {
    if (focus && focus.date === date && focus.memberId === member.id && replies.some((r) => r.postId === focus.postId)) {
      setOpen(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  // 타래 접기/펼치기 버튼: 맨 위 일기의 '댓글' 버튼 오른쪽에 붙어요
  const repliesToggle = replies.length > 0 && (
    <button
      type="button" className={`replies-toggle icon-only ${open ? 'open' : ''}`} onClick={toggle} aria-expanded={open}
      title={open ? '타래 접기' : `타래 ${replies.length}개 펼치기`} aria-label={open ? '타래 접기' : `타래 ${replies.length}개 펼치기`}
    >
      {/* 접힘 = 빈 신문, 펼침 = 채운 신문. 옆 숫자는 타래 개수 */}
      <Icon name={open ? 'repliesOpen' : 'replies'} inherit />
      <span className="replies-toggle-count">{replies.length}</span>
    </button>
  )

  // 타래 추가 버튼: 접힌 타래 아이콘(빈 신문)과 같은 모양
  //  - 타래가 없으면: 첫 글의 댓글·반응 줄 오른쪽에
  //  - 타래가 있으면: 가장 최근 타래의 댓글·반응 줄 오른쪽에 (첫 글 자리는 타래 접기·펼치기)
  const startReply = () => { setReplying(true); setOpen(true) }
  const addReplyBtn = canReply && (
    <button
      type="button" className={`replies-toggle icon-only reply-add ${replying ? 'active' : ''}`}
      onClick={startReply} disabled={replying} title="타래 추가" aria-label="타래 추가"
    >
      <Icon name="replies" inherit />
    </button>
  )
  const newestReplyId = replies.reduce(
    (best, p) => (!best || (p.json.createdAt || '') >= (best.json.createdAt || '') ? p : best), null,
  )?.postId

  const footerFor = (p, isHead) => {
    if (isHead) return replies.length > 0 ? repliesToggle : addReplyBtn
    return p.postId === newestReplyId ? addReplyBtn : null
  }

  const card = (p, isHead) => (
    <EntryCard
      footerExtra={footerFor(p, isHead)}
      actionsInBox={isHead}
      actionsTarget={isHead ? actionsSlot : null}
      entry={p.json}
      sha={p.sha}
      date={date}
      memberId={member.id}
      postId={p.postId}
      isLastOfMember={totalPosts === 1}
      onDeleted={() => onRemoved?.(p.postId, member.id)}
    />
  )

  const sub = showDate ? formatBoxDate(date) : null

  return (
    <section className="card entry-card post-box member-theme" style={memberThemeStyle(member)}>
      {/* 상자 머리: 왼쪽에 [사진] 이름 · 시각, 오른쪽 위에 그 일기의 인용·북마크·수정·삭제 버튼 */}
      <header className="entry-card-header">
        <AuthorLine member={member} time={formatClock(root.json.createdAt)} sub={sub} />
        <div className="post-box-actions" ref={setActionsSlot} />
      </header>

      {card(root, true)}

      {((open && replies.length > 0) || (canReply && replying)) && (
        <div className="replies">
          {open && replies.length > 0 && (
            <ol className="thread-list">
              {replies.map((p) => (
                <li className="thread-item" key={p.postId}>{card(p, false)}</li>
              ))}
            </ol>
          )}
          {canReply && replying && (
            <div className="reply-composer">
              <EntryEditor
                date={date}
                memberId={member.id}
                parentId={root.postId}
                initialEntry={null}
                initialSha={undefined}
                placeholder="이 텔레파시에 이어서 작성하기"
                onSaved={(entry, sha, postId) => {
                  onAdded?.({ memberId: member.id, postId, json: entry, sha })
                  setReplying(false)
                }}
                onCancel={() => setReplying(false)}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function formatBoxDate(dateStr) {
  const [y, m, d] = dateStr.split('-')
  return `${y}년 ${Number(m)}월 ${Number(d)}일`
}

// 오늘 인용을 고르면 작성칸이 열리게 하는 훅 (타임라인에서 씀)
export function useQuoteAutoCompose(isMine, date, setComposing) {
  const app = useApp()
  const quoteCount = app?.quoteDraft?.length || 0
  useEffect(() => {
    if (isMine && quoteCount > 0 && date === todayStr()) setComposing(true)
  }, [isMine, quoteCount, date, setComposing])
}
