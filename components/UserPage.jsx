import React, { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { loadIndex } from '../lib/dataModel.js'
import { memberThemeStyle } from '../lib/theme.js'
import Avatar from './Avatar.jsx'
import Icon from './Icon.jsx'
import DateNav from './DateNav.jsx'
import DayTimeline from './DayTimeline.jsx'
import GalleryView from './GalleryView.jsx'
import BookmarksView from './BookmarksView.jsx'
import TagsView from './TagsView.jsx'

// 개인 페이지: 한 사람의 레파시 · 갤러리 · 북마크 · 태그를 탭처럼 오가며 봐요.
//  - 레파시: 홈과 같은 날짜 바 + 타임라인인데, 그 사람의 글만
//  - 북마크는 본인만 볼 수 있어서, 다른 사람의 개인 페이지에는 북마크 탭이 없어요.
export default function UserPage({ userId, tab, onTab, selectedDate, onSelectDate }) {
  const auth = useAuth()
  const member = auth.members.find((m) => m.id === userId)
  const isMe = auth.currentMember?.id === userId
  const [index, setIndex] = useState({})

  const refreshIndex = useCallback(async () => {
    const { json } = await loadIndex(auth.client)
    setIndex(json)
  }, [auth.client])
  useEffect(() => { refreshIndex() }, [refreshIndex])

  // 북마크 탭이 없는 사람 페이지에서 북마크가 골라져 있으면 레파시로
  const current = tab === 'bookmarks' && !isMe ? 'posts' : tab

  if (!member) return null

  const tabs = [
    { key: 'posts', icon: 'home', label: `${member.displayName}레파시` },
    { key: 'gallery', icon: 'gallery', label: '갤러리' },
    ...(isMe ? [{ key: 'bookmarks', icon: 'bookmarks', label: '북마크' }] : []),
    { key: 'tags', icon: 'tags', label: '태그' },
  ]

  return (
    <div className="user-page member-theme" style={memberThemeStyle(member)}>
      <div className="user-page-head">
        <Avatar member={member} size={44} />
        <h2 className="detail-heading user-page-title">{member.displayName}레파시</h2>
      </div>

      <div className="user-page-tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={current === t.key}
            className={`round-btn user-tab ${current === t.key ? 'active' : ''}`}
            onClick={() => onTab(t.key)} title={t.label} aria-label={t.label}
          >
            <Icon name={t.icon} />
          </button>
        ))}
      </div>

      {current === 'posts' && (
        <div className="home-page">
          <DateNav index={index} dotMemberId={userId} selectedDate={selectedDate} onSelectDate={onSelectDate} />
          <DayTimeline date={selectedDate} memberId={userId} onChanged={refreshIndex} />
        </div>
      )}
      {current === 'gallery' && <GalleryView key={userId} memberId={userId} />}
      {current === 'bookmarks' && isMe && <BookmarksView />}
      {current === 'tags' && <TagsView key={userId} memberId={userId} />}
    </div>
  )
}
