// A deterministic, session-local projection of committed DSH events. It never
// submits input or asserts that a reported todo has been independently verified.
const cleanText = (value) => typeof value === 'string' ? value.trim() : ''

export function initCoachSession(header, inheritedEventCount) {
  const id = cleanText(header?.id)
  if (!id || header?.origin === 'subagent') return null
  if ((header?.isSeeded || header?.parentSession) && (!Number.isSafeInteger(inheritedEventCount) || inheritedEventCount < 0)) return null
  return {
    schema: 'dsh-ai-agent-coach/session-task/v1',
    id: `session-task:${id}`,
    sessionId: id,
    inheritedEventCount: Number.isSafeInteger(inheritedEventCount) && inheritedEventCount >= 0 ? inheritedEventCount : 0,
    goal: '', goalRef: null, goalRedacted: false, todos: [], todoRef: null, running: false,
    lastTurnReason: null, lastEventSeq: -1, todoSource: null, incomplete: false,
  }
}

function userText(message) {
  if (message?.role !== 'user' || (message.source && message.source.kind !== 'user')) return ''
  const parts = Array.isArray(message.content) ? message.content : []
  return parts.filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n').trim()
}

function normalizeTodos(args) {
  if (!Array.isArray(args?.todos)) return null
  const titles = new Set()
  const valid = args.todos.every((todo) => {
    const title = cleanText(todo?.content)
    if (!title || title !== todo.content || titles.has(title) || !['pending', 'in_progress', 'completed'].includes(todo.status)) return false
    titles.add(title)
    return true
  })
  if (!valid) return null
  return args.todos.map((todo) => ({ content: todo.content, status: todo.status }))
}

export function applyCoachSessionEvent(state, event) {
  if (!state || !event || !Number.isSafeInteger(event.seq) || event.seq <= state.lastEventSeq || event.seq < state.inheritedEventCount) return state
  let next = { ...state, lastEventSeq: event.seq }
  const data = event.data || {}
  const replacement = event.surfaceOp
  if (replacement && typeof replacement === 'object' && replacement.op === 'replace' && state.goalRef &&
      Number.isSafeInteger(replacement.startSeq) && Number.isSafeInteger(replacement.endSeq) &&
      state.goalRef.seq >= replacement.startSeq && state.goalRef.seq <= replacement.endSeq) {
    // Until a surface-aware reconstruction is available, do not retain or
    // redisplay text removed from the visible session.
    next.goal = ''
    next.goalRef = null
    next.goalRedacted = true
  }
  if (event.type === 'user/message' && !state.goal && !state.goalRedacted && !next.goalRedacted) {
    const value = userText(data)
    // Earlier versions inserted this as a synthetic user message. Never adopt it
    // as a human goal when replaying existing sessions.
    if (value && !value.startsWith('AI 教练已自动绑定当前会话（')) {
      next.goal = value.slice(0, 2000)
      next.goalRef = { sessionId: state.sessionId, seq: event.seq }
    }
  } else if (event.type === 'turn/start') {
    next.running = true
    next.lastTurnReason = null
    next.todos = []
    next.todoRef = null
    next.todoSource = null
  } else if (event.type === 'turn/end') {
    next.running = false
    next.lastTurnReason = cleanText(data.reason?.kind) || 'unknown'
  } else if (event.type === 'todo/write') {
    // DSH records the committed todo state as a dedicated durable event. Tool
    // arguments/results are not authority (the PTC transport also emits them).
    const todos = state.running ? normalizeTodos(data) : null
    if (todos) {
      next.todos = todos
      next.todoRef = { sessionId: state.sessionId, seq: event.seq }
      next.todoSource = 'todo/write'
      next.incomplete = false
    } else {
      next.todos = []
      next.todoRef = null
      next.todoSource = null
      next.incomplete = true
    }
  }
  return next
}

export function coachSessionView(state) {
  if (!state) return null
  const { pendingCalls, inheritedEventCount, ...view } = state
  const total = view.todos.length
  const reportedDone = view.todos.filter((item) => item.status === 'completed').length
  return { ...view, running: null, todos: view.todos.map((item) => ({ ...item })), goalRef: view.goalRef ? { ...view.goalRef } : null, todoRef: view.todoRef ? { ...view.todoRef } : null, progress: { total, reportedDone, basis: 'session-todo-report', verified: false, incomplete: view.incomplete } }
}

export function foldCoachSession(header, inheritedEventCount, events) {
  if (!Array.isArray(events)) throw new TypeError('events must be a complete ordered session log')
  for (let i = 0; i < events.length; i += 1) {
    if (!Number.isSafeInteger(events[i]?.seq) || (i > 0 && events[i].seq !== events[i - 1].seq + 1)) throw new Error('session log is missing, duplicate, or out-of-order')
  }
  return events.reduce(applyCoachSessionEvent, initCoachSession(header, inheritedEventCount))
}
