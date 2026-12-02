import React, { useEffect, useMemo, useState } from 'react'
import { todayStr } from '../lib/dataModel.js'
import { formatDateHeading } from '../lib/format.js'
import Icon from './Icon.jsx'

// 날짜 바: ‹  2026년 12월 2일 (수) ▾  ›   [오늘]
//  - ‹ › : 하루 전 / 하루 뒤
//  - 날짜를 누르면(▾) 연도 · 월 · 일을 골라요. 글이 있는 날에는 작은 점이 찍혀요.
// index: { 'YYYY-MM-DD': [멤버 id, ...] }  /  dotMemberId가 있으면 그 사람이 쓴 날만 점
export default function DateNav({ index = {}, dotMemberId = null, selectedDate, onSelectDate }) {
  const today = todayStr()
  const [open, setOpen] = useState(false)
  const [sy, sm] = selectedDate.split('-').map(Number)
  const [pick, setPick] = useState({ year: sy, month: sm - 1 })

  // 다른 곳(검색·알림 등)에서 날짜가 바뀌면 고르는 창도 그 달로
  useEffect(() => { setPick({ year: sy, month: sm - 1 }) }, [sy, sm])

  function shiftDay(delta) {
    const [y, m, d] = selectedDate.split('-').map(Number)
    onSelectDate(todayStr(new Date(y, m - 1, d + delta)))
  }

  const hasPost = (date) => {
    const ids = index[date] || []
    return dotMemberId ? ids.includes(dotMemberId) : ids.length > 0
  }

  const weeks = useMemo(() => buildMonthGrid(pick.year, pick.month), [pick])

  function choose(date) {
    onSelectDate(date)
    setOpen(false)
  }

  const [ty, tm] = today.split('-').map(Number)

  return (
    <div className="date-nav card">
      <div className="date-nav-bar">
        <span className="date-nav-side" />
        <div className="date-nav-center">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => shiftDay(-1)} aria-label="하루 전">
            <Icon name="prev" />
          </button>
          <button
            type="button" className={`date-nav-title ${open ? 'open' : ''}`} onClick={() => setOpen((v) => !v)}
            aria-expanded={open} title="날짜 고르기"
          >
            {formatDateHeading(selectedDate)}
            <Icon name={open ? 'sortUp' : 'sortDown'} inherit className={open ? 'caret-up' : 'caret-down'} />
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => shiftDay(1)} aria-label="하루 뒤">
            <Icon name="next" />
          </button>
        </div>
        <span className="date-nav-side right">
          <button type="button" className="calendar-today-btn" onClick={() => { choose(today) }}>오늘</button>
        </span>
      </div>

      {open && (
        <div className="date-picker">
          <div className="calendar-picker-year">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setPick((p) => ({ ...p, year: p.year - 1 }))} aria-label="이전 해">
              <Icon name="prev" />
            </button>
            <span>{pick.year}년</span>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setPick((p) => ({ ...p, year: p.year + 1 }))} aria-label="다음 해">
              <Icon name="next" />
            </button>
          </div>
          <div className="date-picker-months">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i} type="button"
                className={`date-picker-month ${i === pick.month ? 'current' : ''} ${pick.year === ty && i === tm - 1 ? 'today' : ''}`}
                onClick={() => setPick((p) => ({ ...p, month: i }))}
              >
                {i + 1}월
              </button>
            ))}
          </div>
          <div className="calendar-weekdays">
            {['일', '월', '화', '수', '목', '금', '토'].map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="date-picker-days">
            {weeks.flat().map((cell, i) => {
              if (!cell) return <span key={i} />
              const date = `${pick.year}-${String(pick.month + 1).padStart(2, '0')}-${String(cell).padStart(2, '0')}`
              return (
                <button
                  key={i} type="button"
                  className={`date-picker-day ${date === selectedDate ? 'selected' : ''} ${date === today ? 'today' : ''}`}
                  onClick={() => choose(date)}
                >
                  {cell}
                  {hasPost(date) && <span className="date-picker-dot" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function buildMonthGrid(year, month) {
  const first = new Date(year, month, 1).getDay()
  const days = new Date(year, month + 1, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
