import React, { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { loadIndex } from '../lib/dataModel.js'
import DateNav from './DateNav.jsx'
import DayTimeline from './DayTimeline.jsx'

// 메인 홈: 날짜 바 + 그 날짜의 모두의 텔레파시를 하나의 타임라인으로
export default function CalendarPage({ selectedDate, onSelectDate }) {
  const auth = useAuth()
  const [index, setIndex] = useState({})

  const refreshIndex = useCallback(async () => {
    const { json } = await loadIndex(auth.client)
    setIndex(json)
  }, [auth.client])

  useEffect(() => { refreshIndex() }, [refreshIndex])

  return (
    <div className="home-page">
      <DateNav index={index} selectedDate={selectedDate} onSelectDate={onSelectDate} />
      <DayTimeline date={selectedDate} onChanged={refreshIndex} />
    </div>
  )
}
