import React from 'react'
import { useApp } from '../context/AppContext.jsx'
import Avatar from './Avatar.jsx'

// 글 머리의 [프로필 사진] 이름 · 시각  (사진이나 이름을 누르면 그 사람의 개인 페이지로)
// avatarClass: 타래 글에서는 사진을 왼쪽 세로줄에 놓기 위해 클래스를 따로 줘요.
export default function AuthorLine({ member, time, sub, avatarSize = 36, avatarClass = '' }) {
  const app = useApp()
  const open = () => member && app?.openUser(member.id)
  return (
    <div className="author-line">
      <button
        type="button" className={`author-avatar-btn ${avatarClass}`} onClick={open}
        title={`${member?.displayName || ''}의 개인 페이지`} aria-label={`${member?.displayName || ''}의 개인 페이지`}
      >
        <Avatar member={member} size={avatarSize} />
      </button>
      <div className="author-text">
        <div className="author-name-row">
          <button type="button" className="entry-card-name author-name-btn" onClick={open}>{member?.displayName}</button>
          {time && <span className="entry-card-date author-time">{time}</span>}
        </div>
        {sub && <div className="entry-card-date">{sub}</div>}
      </div>
    </div>
  )
}
