import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { cachedPosts, forgetDay, listPosts } from '../lib/dataModel.js'
import { DIARY_WORD } from '../config.js'
import { ComposerBox, PostBox, groupIntoBoxes, lastActivity, useQuoteAutoCompose } from './EntryThread.jsx'

// 하나의 타임라인: 그 날짜의 텔레파시를 사람 구분 없이 한 줄로, 최근 활동순(위가 최신)으로 보여줘요.
// 예전에 쓴 글이라도 타래에 새 글이 달리면 다시 맨 위로 올라와요.
// memberId가 있으면 그 사람 글만 (개인 페이지)
export default function DayTimeline({ date, memberId = null, onChanged }) {
  const auth = useAuth()
  const me = auth.currentMember
  const [posts, setPosts] = useState(undefined) // undefined = 불러오는 중
  const [error, setError] = useState(null)
  const [composing, setComposing] = useState(false)
  const canWrite = !memberId || memberId === me?.id

  const [reloadTick, setReloadTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    // 한 번 열어본 날짜는 기억해 둔 걸 바로 보여주고, 뒤에서 최신 내용을 받아 바꿔요
    const cached = cachedPosts(date, memberId)
    setPosts(cached)
    setError(null)
    setComposing(false)
    listPosts(auth.client, date, memberId)
      .then((list) => { if (!cancelled) setPosts(list) })
      .catch((e) => {
        if (cancelled) return
        if (cached === undefined) setPosts(null) // 처음부터 실패 → '다시 불러오기'
        setError(e.message || '불러오지 못했어요.')
      })
    return () => { cancelled = true }
  }, [date, memberId, auth.client, reloadTick])

  useQuoteAutoCompose(canWrite, date, setComposing)

  if (posts === undefined) return <div className="card skeleton-card" />
  if (posts === null) {
    return (
      <div className="day-posts timeline">
        <div className="load-failed card">
          <p>{error || '불러오지 못했어요.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => setReloadTick((t) => t + 1)}>다시 불러오기</button>
        </div>
      </div>
    )
  }

  const boxes = groupIntoBoxes(posts).sort((a, b) => (lastActivity(a) < lastActivity(b) ? 1 : -1))

  function added(post) {
    forgetDay(date)
    setPosts((prev) => [...(prev || []), post])
    setComposing(false)
    onChanged?.()
  }
  function removed(postId, authorId) {
    forgetDay(date)
    setPosts((prev) => (prev || []).filter((p) => !(p.memberId === authorId && p.postId === postId)))
    onChanged?.()
  }

  const showComposer = canWrite && composing

  return (
    <div className="day-posts timeline">
      {error && <p className="setup-error">{error}</p>}

      {canWrite && !showComposer && (
        <button type="button" className="thread-add-btn" onClick={() => setComposing(true)}>
          + 새 {DIARY_WORD}
        </button>
      )}
      {showComposer && (
        <ComposerBox
          member={me}
          date={date}
          onAdded={added}
          onCancel={() => setComposing(false)}
        />
      )}

      {boxes.map(({ root, replies }) => {
        const author = auth.members.find((m) => m.id === root.memberId)
        if (!author) return null
        return (
          <PostBox
            key={`${root.memberId}:${root.postId}`}
            member={author}
            date={date}
            root={root}
            replies={replies}
            canReply={author.id === me?.id}
            totalPosts={posts.filter((p) => p.memberId === author.id).length}
            onAdded={added}
            onRemoved={removed}
          />
        )
      })}

      {boxes.length === 0 && !showComposer && (
        <p className="feed-empty">이 날은 아직 {DIARY_WORD}가 없어요.</p>
      )}
    </div>
  )
}
