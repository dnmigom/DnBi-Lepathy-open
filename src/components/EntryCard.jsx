import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { notifyComment, notifyQuotes, notifyReaction, unnotifyComment } from '../lib/inbox.js'
import { makeSnapshot, targetKey } from '../lib/userState.js'
import { changeQuoteRefs, commentQuotes } from '../lib/quoteRefs.js'
import {
  deleteEntry, imagePath, makeCommentId, saveEntry, toggleReaction,
  withEditedComment, withNewComment, withoutComment, rememberPost,
} from '../lib/dataModel.js'
import { resizeImageFile } from '../lib/image.js'
import { clearFoldState, useFoldState } from '../lib/foldState.js'
import { commentDomId, formatClock, postDomId } from '../lib/format.js'
import { DEFAULT_BODY_OPEN, PREVIEW_HEIGHT_PX } from '../config.js'
import RemoteImage from './RemoteImage.jsx'
import Lightbox from './Lightbox.jsx'
import ReactionBar from './ReactionBar.jsx'
import CommentList from './CommentList.jsx'
import CommentForm from './CommentForm.jsx'
import EntryEditor from './EntryEditor.jsx'
import Icon from './Icon.jsx'
import QuoteBox from './QuoteBox.jsx'
import QuoteButton from './QuoteButton.jsx'
import RichText from './RichText.jsx'
import MoreMenu from './MoreMenu.jsx'
import { copyLink } from '../lib/shareLink.js'
import AuthorLine from './AuthorLine.jsx'

// 스레드 안의 글 하나. 작성자 이름/아바타는 스레드(EntryThread) 머리에 한 번만 보여요.
export default function EntryCard({
  entry: initialEntry, sha: initialSha, date, memberId, postId,
  isLastOfMember = true, onDeleted,
  actionsInBox = false, // true면 시각·버튼 줄을 그리지 않고, 버튼은 actionsTarget(상자 오른쪽 위)에 그려요
  actionsTarget = null,
  footerExtra = null, // 댓글 버튼 오른쪽에 붙일 것 (상자 맨 위 일기의 '타래 접기/펼치기' 버튼)
}) {
  const auth = useAuth()
  const app = useApp()
  const [entry, setEntry] = useState(initialEntry)
  const [sha, setSha] = useState(initialSha)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [lightboxPath, setLightboxPath] = useState(null)

  // 뒤에서 최신 내용을 새로 받아오면(같은 날짜를 다시 열었을 때) 화면의 글도 바꿔요
  useEffect(() => {
    if (initialSha && initialSha !== sha && !editing && !busy) {
      setEntry(initialEntry)
      setSha(initialSha)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSha])
  // 내가 바꾼 내용(댓글·반응·수정)은 기억해 둔 목록에도 반영 → 다시 열 때 예전 내용이 잠깐 보이지 않게
  useEffect(() => {
    if (sha && sha !== initialSha) rememberPost(date, memberId, postId, entry, sha)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sha])

  const foldKey = `${auth.session?.owner}/${auth.session?.repo}:${date}:${memberId}:${postId}`
  const [bodyOpen, toggleBody, setBodyOpen] = useFoldState(`${foldKey}:body`, DEFAULT_BODY_OPEN)
  // 댓글 접기/펼치기
  //  - 댓글이 하나도 없으면: 항상 접힌 채로 시작해요. (댓글을 쓰려고 열어도 기억하지 않아요)
  //  - 댓글이 하나라도 있으면: 기본은 펼침. 직접 접거나 펼친 건 글마다 기억해요.
  //  - 댓글이 없다가 처음 달리면: 펼쳐요.
  const hasComments = (entry.comments?.length || 0) > 0
  const [savedCommentsOpen, toggleSavedComments, setSavedCommentsOpen] = useFoldState(`${foldKey}:comments`, true)
  const [emptyCommentsOpen, setEmptyCommentsOpen] = useState(false)
  const commentsOpen = hasComments ? savedCommentsOpen : emptyCommentsOpen
  const toggleComments = hasComments ? toggleSavedComments : () => setEmptyCommentsOpen((v) => !v)
  const setCommentsOpen = (v) => (hasComments ? setSavedCommentsOpen(v) : setEmptyCommentsOpen(v))
  const hadComments = useRef(hasComments)
  useEffect(() => {
    if (!hadComments.current && hasComments) setSavedCommentsOpen(true)
    hadComments.current = hasComments
  }, [hasComments, setSavedCommentsOpen])

  // 알림·검색·북마크·인용에서 이 글(또는 이 글의 댓글)로 이동해 왔을 때:
  // 필요한 부분을 펼치고, 그 위치로 스크롤해서 잠깐 강조해요.
  // (타이머는 이 글이 화면에서 사라질 때만 멈춰요. 이동 요청을 지우는 순간 멈추면 스크롤이 안 돼요)
  const focus = app?.focus
  const focusTimer = useRef(null)
  useEffect(() => () => clearInterval(focusTimer.current), [])
  useEffect(() => {
    if (!focus || focus.date !== date || focus.memberId !== memberId || focus.postId !== postId) return
    if (focus.commentId) setCommentsOpen(true)
    else setBodyOpen(true)
    app.clearFocus()
    const id = focus.commentId ? commentDomId(focus.commentId) : postDomId(date, memberId, postId)
    const block = focus.commentId ? 'center' : 'start'
    let tries = 0
    clearInterval(focusTimer.current)
    focusTimer.current = setInterval(() => {
      const el = document.getElementById(id)
      if (el || ++tries > 30) clearInterval(focusTimer.current)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block })
        el.classList.add('flash')
        setTimeout(() => el.classList.remove('flash'), 1800)
      }
    }, 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  // 본문이 미리보기 높이보다 길 때만 접기/펼치기 버튼을 보여줘요.
  const bodyInnerRef = useRef(null)
  const [canFold, setCanFold] = useState(false)
  useLayoutEffect(() => {
    const el = bodyInnerRef.current
    if (!el) return undefined
    const measure = () => setCanFold(el.scrollHeight > PREVIEW_HEIGHT_PX + 24)
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [editing, entry.content, entry.images?.length, entry.quotes?.length])

  const author = auth.members.find((m) => m.id === memberId)
  const isMine = auth.currentMember?.id === memberId
  const moodTags = entry.moodTags || []

  async function persist(nextEntry) {
    const { entry: saved, sha: nextSha } = await saveEntry(auth.client, date, memberId, postId, nextEntry, sha)
    setEntry(saved)
    setSha(nextSha)
  }

  async function handleToggleReaction(emoji) {
    if (busy) return
    setBusy(true)
    const prev = entry
    const optimistic = toggleReaction(entry, emoji, auth.currentMember.id)
    const added = (optimistic.reactions?.[emoji] || []).includes(auth.currentMember.id)
    setEntry(optimistic)
    try {
      await persist(optimistic)
      // 다른 사람 글에 반응을 남기면 글쓴이에게 알림 (취소하면 알림도 지워져요)
      notifyReaction(auth.client, {
        me: auth.currentMember.id, date, postAuthor: memberId, postId, reactionKey: emoji, added, postText: entry.content,
      })
    } catch (e) {
      setEntry(prev) // 실패하면 되돌리기
    } finally {
      setBusy(false)
    }
  }

  async function handleAddComment({ text, imageFile, quotes = [] }) {
    let imgPath = null
    if (imageFile) {
      const { base64, extension } = await resizeImageFile(imageFile)
      imgPath = imagePath(date, auth.currentMember.id, `comment.${extension}`)
      await auth.client.putBase64File(imgPath, base64, { message: `댓글 이미지 (${date})` })
    }
    const comment = {
      id: makeCommentId(),
      author: auth.currentMember.id,
      text,
      image: imgPath,
      createdAt: new Date().toISOString(),
    }
    if (quotes.length) comment.quotes = quotes // 댓글 안의 인용 상자들 (공유 링크를 붙여넣은 것)
    const before = entry.comments || []
    await persist(withNewComment(entry, comment))
    if (quotes.length) {
      // 인용 기록(원래 글의 인용 횟수·목록)과 인용 알림
      const ref = { date, memberId, postId, commentId: comment.id, from: comment.author, text: (text || '').slice(0, 100), createdAt: comment.createdAt }
      changeQuoteRefs(auth.client, { add: quotes.map((q) => q.key), ref }).then((items) => items && app?.setQuoteRefs(items)).catch(() => {})
      notifyQuotes(auth.client, { me: comment.author, date, postId, postAuthor: memberId, commentId: comment.id, content: text, quotes })
    }
    // 글쓴이와 이 글에 댓글을 단 사람들에게 알림 (실패해도 댓글 자체에는 영향 없음)
    notifyComment(auth.client, {
      me: auth.currentMember.id, date, postAuthor: memberId, postId, comment, existingComments: before,
    })
  }

  // 댓글 반응: 그 댓글의 reactions만 바꿔서 저장 (새 반응은 오른쪽 끝에 붙어요)
  async function handleToggleCommentReaction(commentId, key) {
    if (busy) return
    setBusy(true)
    const prev = entry
    const next = {
      ...entry,
      comments: (entry.comments || []).map((c) => (c.id === commentId ? toggleReaction(c, key, auth.currentMember.id) : c)),
    }
    setEntry(next)
    try {
      await persist(next)
    } catch (e) {
      setEntry(prev)
    } finally {
      setBusy(false)
    }
  }

  async function handleEditComment(commentId, text) {
    await persist(withEditedComment(entry, commentId, text))
  }

  async function handleDeleteComment(commentId) {
    const removedComment = (entry.comments || []).find((c) => c.id === commentId)
    await persist(withoutComment(entry, commentId))
    const removedQuotes = commentQuotes(removedComment)
    if (removedQuotes.length) {
      changeQuoteRefs(auth.client, { remove: removedQuotes.map((q) => q.key || targetKey(q)), ref: { date, memberId, postId, commentId } })
        .then((items) => items && app?.setQuoteRefs(items)).catch(() => {})
    }
    unnotifyComment(auth.client, { members: auth.members, me: auth.currentMember.id, commentId })
  }

  async function handleDelete() {
    if (busy) return
    if (!window.confirm('정말 이 글을 삭제할까요? 댓글과 반응도 함께 사라지고, 되돌릴 수 없어요.')) return
    setBusy(true)
    try {
      await deleteEntry(auth.client, date, memberId, postId, sha, { keepIndexed: !isLastOfMember })
      clearFoldState(foldKey)
      // 이 글이 인용하던 것들의 인용 기록에서도 빼요
      const qKeys = (entry.quotes || []).map((q) => q.key || targetKey(q))
      if (qKeys.length) {
        changeQuoteRefs(auth.client, { remove: qKeys, ref: { date, memberId, postId } })
          .then((items) => items && app?.setQuoteRefs(items)).catch(() => {})
      }
      onDeleted?.()
    } catch (e) {
      window.alert(e.message || '삭제에 실패했어요.')
      setBusy(false)
    }
  }

  const images = entry.images || (entry.image ? [entry.image] : [])
  const commentCount = entry.comments?.length || 0
  const collapsed = canFold && !bodyOpen
  const quotes = entry.quotes || []
  const postSnapshot = () => makeSnapshot({ type: 'post', date, memberId, postId, entry })
  const myKey = targetKey({ type: 'post', date, memberId, postId })
  const bookmarked = app?.isBookmarked(myKey)
  // 인용된 횟수·북마크된 횟수를 아이콘 옆에 보여줘요 (누구의 글이든)
  const quotedCount = app?.quoteRefsFor(myKey).length || 0
  const bookmarkedCount = app?.bookmarkCountFor(myKey) || 0

  // 인용·북마크·수정·삭제 버튼. actionsTarget이 있으면(상자 맨 위 일기) 상자 오른쪽 위로 옮겨 그려요.
  const actions = !editing && (
          <div className="entry-card-actions">
            <QuoteButton
              className="btn btn-ghost btn-small icon-btn" snapshot={postSnapshot}
            />
            {quotedCount > 0 && (
              <button
                type="button" className="action-count clickable" onClick={() => app.openQuoteList(myKey)}
                title="이 글을 인용한 글 보기" aria-label={`인용 ${quotedCount}회, 목록 보기`}
              >
                {quotedCount}
              </button>
            )}
            <button
              className={`btn btn-ghost btn-small icon-btn ${bookmarked ? 'is-on' : ''}`}
              onClick={() => app.toggleBookmark(postSnapshot())}
              title={bookmarked ? '북마크 해제' : '북마크'} aria-label="북마크" aria-pressed={!!bookmarked}
            >
              <Icon name={bookmarked ? 'bookmarked' : 'bookmark'} />
            </button>
            {bookmarkedCount > 0 && (
              <span className="action-count" title={`${bookmarkedCount}명이 북마크했어요`}>{bookmarkedCount}</span>
            )}
            {/* 맨 오른쪽 '…': 수정 / 링크 복사 / 삭제 (수정·삭제는 내 글만) */}
            <MoreMenu
              label="더보기"
              items={[
                isMine && { key: 'edit', icon: 'edit', label: '수정', onClick: () => setEditing(true) },
                { key: 'link', icon: 'share', label: '링크 복사', onClick: () => copyLink({ type: 'post', date, memberId, postId }) },
                isMine && { key: 'delete', icon: 'delete', label: '삭제', onClick: handleDelete, danger: true, disabled: busy },
              ]}
            />
          </div>
  )

  return (
    <article className="entry-post" id={postDomId(date, memberId, postId)}>
      {actionsInBox ? (
        actionsTarget && createPortal(actions, actionsTarget)
      ) : (
        // 타래 글: 첫 글과 같은 모양으로 [프로필 사진] 이름 · 시각 + 오른쪽 위 버튼
        <header className="entry-post-header reply-header">
          <AuthorLine member={author} time={formatClock(entry.createdAt)} avatarClass="reply-avatar" />
          {actions}
        </header>
      )}

      {moodTags.length > 0 && !editing && (
        <div className="entry-mood-tags">
          {moodTags.map((tag) => (
            <span key={tag} className="entry-mood-tag">{tag}</span>
          ))}
        </div>
      )}

      {editing ? (
        <EntryEditor
          date={date}
          memberId={memberId}
          postId={postId}
          initialEntry={entry}
          initialSha={sha}
          onSaved={(e, s) => { setEntry(e); setSha(s); setEditing(false) }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>

          <div
            className={`entry-body ${collapsed ? 'collapsed' : ''}`}
            style={collapsed ? { maxHeight: PREVIEW_HEIGHT_PX } : undefined}
          >
            <div ref={bodyInnerRef}>
              {entry.content ? (
                <div className="entry-content"><RichText text={entry.content} color={author?.color} /></div>
              ) : quotes.length === 0 && (
                <p className="entry-content empty">글 없이 기록만 남겼어요.</p>
              )}
              {quotes.length > 0 && (
                <div className="quote-list">
                  {quotes.map((q) => <QuoteBox key={q.key || targetKey(q)} quote={q} />)}
                </div>
              )}
              {images.length > 0 && (
                <div className="entry-image-grid">
                  {images.map((path) => (
                    <button
                      type="button"
                      key={path}
                      className="entry-image-btn"
                      onClick={() => setLightboxPath(path)}
                      aria-label="사진 크게 보기"
                      tabIndex={collapsed ? -1 : 0}
                    >
                      <RemoteImage path={path} className="entry-image" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {canFold && (
            <button type="button" className="fold-toggle" onClick={toggleBody} aria-expanded={bodyOpen}>
              {bodyOpen ? <>접기 <Icon name="sortUp" inherit className="caret-up" /></> : <>펼쳐서 전체 보기{images.length > 0 ? ` (사진 ${images.length}장)` : ''} <Icon name="sortDown" inherit className="caret-down" /></>}
            </button>
          )}
        </>
      )}

      <div className="entry-post-footer">
        {/* 댓글 버튼: 아이콘만 (댓글이 있으면 옆에 개수). 접힘 = 빈 말풍선, 펼침 = 채운 말풍선 */}
        <button
          type="button"
          className={`comment-toggle icon-only ${commentsOpen ? 'open' : ''}`}
          onClick={toggleComments}
          aria-expanded={commentsOpen}
          title={commentsOpen ? '댓글 접기' : commentCount > 0 ? `댓글 ${commentCount}개 보기` : '댓글'}
          aria-label={commentsOpen ? '댓글 접기' : commentCount > 0 ? `댓글 ${commentCount}개 보기` : '댓글'}
        >
          <Icon name={commentsOpen ? 'commentOpen' : 'comment'} inherit />
          {commentCount > 0 && <span className="comment-toggle-count">{commentCount}</span>}
        </button>
        {/* 댓글 버튼 오른쪽에 반응 (새 반응은 오른쪽 끝에 붙어요) */}
        <ReactionBar entry={entry} onToggle={handleToggleReaction} />
        <span className="footer-spacer" />
        {footerExtra}
      </div>

      {commentsOpen && (
        <div className="comment-section">
          <CommentList
            comments={entry.comments}
            date={date}
            postAuthor={memberId}
            postId={postId}
            onEditComment={handleEditComment}
            onToggleCommentReaction={handleToggleCommentReaction}
            onDeleteComment={handleDeleteComment}
          />
          <CommentForm onSubmit={handleAddComment} />
        </div>
      )}

      <Lightbox path={lightboxPath} onClose={() => setLightboxPath(null)} />
    </article>
  )
}
