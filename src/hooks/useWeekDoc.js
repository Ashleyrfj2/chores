import { useEffect, useState, useCallback, useRef } from 'react'
import { WEEK_START_ISO } from '../data/choresData.jsx'
import { request } from '../services/api.js'

const blankWeek = () => ({
  todayIndex: 0,
  completedSteps: {},
  parentApproved: {},
  requiredStatus: {},
  optionalStatus: {}
})

export default function useWeekDoc(weekId = WEEK_START_ISO) {
  const [week, setWeek] = useState(blankWeek)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const queue = useRef(Promise.resolve())
  const generation = useRef(0)
  useEffect(() => {
    const current = ++generation.current
    setLoading(true)
    setError('')
    request('/legacy/weeks/' + weekId)
      .then(value => {
        if (current === generation.current) setWeek(value)
      })
      .catch(error => {
        if (current === generation.current) setError(error.message)
      })
      .finally(() => {
        if (current === generation.current) setLoading(false)
      })
    return () => { generation.current++ }
  }, [weekId])

  const update = useCallback((field, key, value) => {
    const current = generation.current
    const run = async () => {
      try {
        const next = await request('/legacy/weeks/' + weekId, {
          method: 'PATCH',
          body: { field, key, value }
        })
        if (generation.current === current) {
          setWeek(next)
          setError('')
        }
      } catch (error) {
        if (generation.current === current) setError(error.message)
      }
    }
    queue.current = queue.current.then(run, run)
    return queue.current
  }, [weekId])
  return {
    ...week,
    loading,
    error,
    updateTodayIndex: value => update('todayIndex', null, value),
    setCompletedStep: (key, value) => update('completedSteps', key, value),
    setParentApprovedField: (key, value) => update('parentApproved', key, value),
    setRequiredField: (key, value) => update('requiredStatus', key, value),
    setOptionalField: (key, value) => update('optionalStatus', key, value)
  }
}
