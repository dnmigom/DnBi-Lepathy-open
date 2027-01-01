import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { makeSnapshot, targetKey } from '../lib/userState.js'
import { commentDomId, formatMonthDayClock } from '../lib/format.js'
import Avatar from './Avatar.jsx'
import RemoteImage from './RemoteImage.jsx'
import Lightbox from './Lightbox.jsx'
import AutoGrowTextarea from './AutoGrowTextarea.jsx'
import Icon from './Icon.jsx'
import ReactionBar from './ReactionBar.jsx'
import QuoteButton from './QuoteButton.jsx'
import QuoteBox from './QuoteBox.jsx'
import RichText from './RichText.jsx'
import MoreMenu from './MoreMenu.jsx'
import { copyLink } from '../lib/shareLink.js'
import { commentQuotes } from '../lib/quoteRefs.js'

// 댓글 목록
//  - 한 줄: [사진] 이름  시각  [반응들][반응 추가]  ……  [인용][북마크][수정][삭제]  (수정·삭제는 내 댓글만)
//  - 우클릭·꾹 누르기 메뉴는 없어요. 글자는 PC·모바일 모두 드래그해서 복사할 수 있어요.
export default function CommentList({
  comments, date, postAuthor, postId, onEditComment, onDeleteComment, onToggleCommentReaction,
}) {
  const auth = useAuth()
  const app = useApp()
  const [lightboxPath, setLightboxPath] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [busyId, setBusyId] = useState(null)

  if (!comments || comments.length === 0) {
    return <p className="comment-empty">아직 댓글이 없어요. 첫 댓글을 남겨보세요.</p>
  }

  function startEdit(c) {
    setEditingId(c.id)
    setEditText(c.text || '')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditText('')
  }

  async function saveEdit(commentId) {
    setBusyId(commentId)
    try {
      await onEditComment(commentId, editText.trim())
      setEditingId(null)
      setEditText('')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(commentId) {
    if (!window.confirm('이 댓글을 삭제할까요? 되돌릴 수 없어요.')) return
    setBusyId(commentId)
    try {
      await onDeleteComment(commentId)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <ul className="comment-list">
        {comments.map((c) => {
          const member = auth.members.find((m) => m.id === c.author)
          const isMine = auth.currentMember?.id === c.author
          const isEditing = editingId === c.id
          const busy = busyId === c.id
          const snap = () => makeSnapshot({ type: 'comment', date, memberId: postAuthor, postId, comment: c })
          const cKey = targetKey({ type: 'comment', date, memberId: postAuthor, postId, commentId: c.id })
          const bookmarked = app?.isBookmarked(cKey)
          // 이 댓글이 인용된 횟수 / 북마크된 횟수 (글과 똑같이 아이콘 옆 숫자)
          const quotedCount = app?.quoteRefsFor?.(cKey).length || 0
          const bookmarkedCount = app?.bookmarkCountFor?.(cKey) || 0
          return (
            <li key={c.id} id={commentDomId(c.id)} data-comment-id={c.id} className={`comment-item ${isMine ? 'mine' : ''}`}>
              <button
                type="button" className="author-avatar-btn" onClick={() => member && app?.openUser(member.id)}
                title={`${member?.displayName || ''}의 개인 페이지`} aria-label={`${member?.displayName || ''}의 개인 페이지`}
              >
                <Avatar member={member} size={26} />
              </button>
              <div className="comment-body">
                <div className="comment-meta">
                  <span className="comment-author" style={member?.color ? { color: member.color } : undefined}>{member?.displayName || c.author}</span>
                  <span className="comment-time">{formatMonthDayClock(c.createdAt)}</span>
                  {/* 반응: 추가된 순서대로 오른쪽에 붙어요 */}
                  {onToggleCommentReaction && (
                    <ReactionBar entry={c} compact onToggle={(key) => onToggleCommentReaction(c.id, key)} />
                  )}
                  {app && date && !isEditing && (
                    <span className="comment-actions">
                      <QuoteButton className="comment-action-btn" snapshot={snap} label="댓글 인용" />
                      {quotedCount > 0 && (
                        <button
                          type="button" className="action-count clickable comment-action-count" onClick={() => app.openQuoteList(cKey)}
                          title="이 댓글을 인용한 글 보기" aria-label={`인용 ${quotedCount}회, 목록 보기`}
                        >
                          {quotedCount}
                        </button>
                      )}
                      <button
                        type="button" className={`comment-action-btn ${bookmarked ? 'is-on' : ''}`}
                        onClick={() => app.toggleBookmark(snap())}
                        title={bookmarked ? '북마크 해제' : '북마크'} aria-label="댓글 북마크" aria-pressed={!!bookmarked}
                      >
                        <Icon name={bookmarked ? 'bookmarked' : 'bookmark'} />
                      </button>
                      {bookmarkedCount > 0 && (
                        <span className="action-count comment-action-count" title={`${bookmarkedCount}명이 북마크했어요`}>{bookmarkedCount}</span>
                      )}
                      {/* 맨 오른쪽 '…': 수정 / 링크 복사 / 삭제 (수정·삭제는 내 댓글만) */}
                      <MoreMenu
                        className="comment-more"
                        label="더보기"
                        items={[
                          isMine && { key: 'edit', icon: 'edit', label: '수정', onClick: () => startEdit(c), disabled: busy },
                          date && { key: 'link', icon: 'share', label: '링크 복사', onClick: () => copyLink({ type: 'comment', date, memberId: postAuthor, postId, commentId: c.id }) },
                          isMine && { key: 'delete', icon: 'delete', label: '삭제', onClick: () => handleDelete(c.id), danger: true, disabled: busy },
                        ]}
                      />
                    </span>
                  )}
                </div>

                {isEditing ? (
                  <div className="comment-edit-form">
                    <AutoGrowTextarea
                      className="comment-edit-textarea"
                      value={editText}
                      autoFocus
                      onChange={(e) => setEditText(e.target.value)}
                      onSubmitKey={() => saveEdit(c.id)}
                      disabled={busy}
                    />
                    <div className="comment-edit-actions">
                      <button type="button" className="btn btn-ghost btn-small" onClick={cancelEdit}>취소</button>
                      <button type="button" className="btn btn-primary btn-small" onClick={() => saveEdit(c.id)} disabled={busy}>
                        {busy ? '저장 중...' : '저장'}
                      </button>
                    </div>
                  </div>
                ) : (
                  c.text && <div className="comment-text"><RichText text={c.text} color={member?.color} /></div>
                )}

                {/* 댓글로 인용한 글/댓글 (누르면 원래 자리로) */}
                {commentQuotes(c).length > 0 && (
                  <div className="comment-quote">
                    {commentQuotes(c).map((q) => <QuoteBox key={q.key || targetKey(q)} quote={q} />)}
                  </div>
                )}

                {c.image && (
                  <button
                    type="button" className="comment-image-btn"
                    onClick={() => setLightboxPath(c.image)} aria-label="사진 크게 보기"
                  >
                    <RemoteImage path={c.image} className="comment-image" />
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <Lightbox path={lightboxPath} onClose={() => setLightboxPath(null)} />
    </>
  )
}
