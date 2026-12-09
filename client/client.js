window.__ModuleLoader__.load({
  id: 'dsh-ai-agent-coach',
  factory: (require) => {
    const module = { exports: {} }
    const React = require('react')
    const { createElement: h, useState, useEffect, useSyncExternalStore } = React

    const NAME = 'dsh-ai-agent-coach'
    const PANEL_ID = 'ai-agent-coach'

    const coachSessionId = (sessionId) => typeof sessionId === 'string' && sessionId.trim() && sessionId.trim() !== 'current' ? sessionId.trim() : null

    // Child agent sessions are not user tasks. Resolve the row through the Host's
    // own session-list hook and render nothing when the origin cannot be
    // confirmed, so subagent conversations get no coach entry.
    function UserSessionOnly({ sessionId, useSessions, children }) {
      const id = coachSessionId(sessionId)
      const hasHook = typeof useSessions === 'function'
      const row = hasHook ? useSessions((state) => state.byId?.[id]) : undefined
      const phase = hasHook ? useSessions((state) => state.phase) : undefined
      if (!id) return null
      if (row?.origin === 'subagent') return null
      if (hasHook && row === undefined && phase === 'ready') return null
      return children
    }

    // The one coaching rule. scripts/guidance-parity.test.mjs fails if this copy
    // and the Host implementation (lib/index.js nextStepFrom) ever disagree.
    const cleanStepText = (value) => typeof value === 'string' ? value.trim() : ''
    function nextStepOf(todos, goal) {
      if (todos === undefined) return { kind: 'unknown', text: '', hint: '该会话的待办尚未同步，暂无法给出下一步' }
      const list = Array.isArray(todos) ? todos.filter((item) => item && typeof item === 'object' && cleanStepText(item.content)) : []
      if (!list.length) {
        const objective = typeof goal === 'string' ? goal.trim() : ''
        return objective
          ? { kind: 'plan', text: `让 AI 针对「${objective.slice(0, 60)}」列出可验收的步骤`, hint: '本轮还没有步骤记录；先让它把目标拆成可验收的步骤' }
          : { kind: 'goal', text: '先在这个会话里写下要完成的目标', hint: '没有目标就没有可指导的下一步' }
      }
      const active = list.find((item) => item.status === 'in_progress')
      if (active) return { kind: 'continue', text: cleanStepText(active.content), hint: '这是它当前报告的进行中步骤；可以让它继续，或要求先给出该步骤的验收证据' }
      const pending = list.find((item) => item.status === 'pending')
      if (pending) return { kind: 'start', text: cleanStepText(pending.content), hint: '当前步骤都已完成报告或未开始；下一个待开始步骤是它' }
      return { kind: 'review', text: '要求它提供每一步的真实证据，并做一次独立评审', hint: '待办都报告为已完成；完成报告不等于验收，需要证据与独立评审' }
    }

    const CSS = `
      .aac-root{--aac-bg:#0b0f14;--aac-panel:#11161d;--aac-soft:#171d26;--aac-line:#29323e;--aac-text:#edf1f7;--aac-muted:#9aa5b4;--aac-brand:#8ab4ff;height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,var(--aac-bg));color:var(--dsw-alias-label-primary,var(--aac-text));font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;overflow:auto}
      @media(prefers-color-scheme:light){.aac-root{--aac-bg:#f6f7f9;--aac-panel:#fff;--aac-soft:#f1f3f6;--aac-line:#dce1e8;--aac-text:#202631;--aac-muted:#5b6573;--aac-brand:#245bd4}}
      .aac-root *{box-sizing:border-box}.aac-root button{font:inherit}
      .aac-shell{max-width:1060px;margin:0 auto;padding:22px 26px 34px}
      .aac-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:14px;border-bottom:1px solid var(--aac-line)}
      .aac-kicker{font-size:11px;letter-spacing:.16em;font-weight:750;color:var(--aac-brand)}
      .aac-title{margin:3px 0 0;font-size:19px;font-weight:680;letter-spacing:-.02em}
      .aac-sub{margin:6px 0 0;color:var(--aac-muted);font-size:12px;line-height:1.6;max-width:720px}
      .aac-link{appearance:none;background:transparent;border:0;padding:0;color:var(--aac-brand);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
      .aac-link:hover{text-decoration-thickness:2px}
      .aac-acts{display:flex;gap:8px;flex:none}
      .aac-btn{white-space:nowrap;flex:none;height:30px;padding:0 13px;border:1px solid var(--aac-line);border-radius:6px;background:transparent;color:var(--aac-text);font-size:12px;cursor:pointer}
      .aac-btn:hover{border-color:var(--aac-brand)}
      .aac-btn:disabled{opacity:.5;cursor:not-allowed}
      .aac-btn.primary{background:var(--aac-brand);border-color:var(--aac-brand);color:#fff;font-weight:650}
      .aac-note{color:var(--aac-muted);font-size:12px;line-height:1.65;margin:10px 0}
      .aac-card{border:1px solid var(--aac-line);border-radius:10px;background:var(--aac-panel);overflow:hidden}
      .aac-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-bottom:1px solid var(--aac-line)}
      .aac-card-head h2{margin:0;font-size:12px;font-weight:650}
      .aac-card-head span{color:var(--aac-muted);font-size:12px}
      .aac-list{display:grid;gap:3px;padding:7px}
      .aac-row{display:grid;gap:6px;text-align:left;width:100%;padding:10px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;cursor:pointer}
      .aac-row:hover{background:var(--aac-soft);border-color:var(--aac-line)}
      .aac-row-top{display:flex;align-items:baseline;gap:8px}
      .aac-row-title{font-size:13px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .aac-row-tag{margin-left:auto;flex:none;font-size:12px;color:var(--aac-muted)}
      .aac-row-sum{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--aac-muted)}
      .aac-row-sum .doing{color:var(--aac-brand)}
      .aac-empty{padding:26px 16px;text-align:center;color:var(--aac-muted);font-size:12px}
      .aac-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
      .aac-stat{border:1px solid var(--aac-line);border-radius:8px;background:var(--aac-panel);padding:10px 12px;display:grid;gap:3px}
      .aac-stat small{font-size:12px;color:var(--aac-muted)}
      .aac-stat b{font-size:13px;font-weight:650}
      .aac-guide{border:1px solid var(--aac-line);border-left:3px solid var(--aac-brand);border-radius:8px;background:var(--aac-panel);padding:12px 14px;display:grid;gap:7px;margin:14px 0}
      .aac-guide small{font-size:12px;color:var(--aac-muted);letter-spacing:.06em}
      .aac-guide-step{margin:0;font-size:13px;font-weight:650;line-height:1.45}
      .aac-guide-hint{margin:0;font-size:12px;color:var(--aac-muted);line-height:1.6}
      .aac-steps{display:grid}
      .aac-step{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 2px;border-bottom:1px solid var(--aac-line)}
      .aac-step:last-child{border-bottom:0}
      .aac-idx{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid var(--aac-line);font-size:12px;color:var(--aac-muted)}
      .aac-step[data-state="completed"] .aac-idx,.aac-step[data-state="in_progress"] .aac-idx{border-color:var(--aac-brand);color:var(--aac-brand)}
      .aac-step-name{display:block;font-size:12px;line-height:1.45}
      .aac-step[data-state="completed"] .aac-step-name{color:var(--aac-muted)}
      .aac-step-sub{display:block;font-size:12px;color:var(--aac-muted);line-height:1.45}
      .aac-tag{font-size:12px;padding:3px 8px;border-radius:999px;border:1px solid var(--aac-line);color:var(--aac-muted);white-space:nowrap}
      .aac-tag.on{color:var(--aac-brand);border-color:var(--aac-brand)}
      .aac-rule{margin-top:14px;padding:9px 11px;border-radius:8px;background:var(--aac-soft);color:var(--aac-muted);font-size:12px;line-height:1.65}
      .aac-foot{margin-top:10px;color:var(--aac-muted);font-size:12px;word-break:break-all}
      .aac-open{white-space:nowrap;height:26px;padding:0 10px;border:1px solid var(--aac-line);border-radius:6px;background:transparent;color:var(--aac-text);font-size:12px;cursor:pointer}
      .aac-open:hover{border-color:var(--aac-brand);color:var(--aac-brand)}
      .aac-mark{display:inline-grid;place-items:center;width:16px;height:16px;border:1px solid var(--aac-brand);border-radius:4px;color:var(--aac-brand);font-size:11px;font-weight:800;line-height:1}
      @media(max-width:720px){.aac-shell{padding:14px 12px 26px}.aac-stats{grid-template-columns:1fr}}
    `

    // Everything the coach shows about a session comes from the Host's own
    // projections on that session's list row: `goal`, `todos`, and the coach
    // record this plugin's Host half folds from its tools.
    const reviewLabels = { pass: '通过', fail: '失败', blocked: '阻塞', invalid: '无效' }
    function reviewOf(coach) {
      const invalid = (reason) => ({ status: 'invalid', results: [], errors: [reason], summary: reason })
      if (coach?.reviewIssue) return invalid(coach.reviewIssue)
      const report = coach?.review
      if (!report) return null
      const contract = coach?.contract
      if (!contract || report.contractId !== contract.id || !contract.contractHash || report.contractHash !== contract.contractHash) return invalid('报告与当前契约 ID 或完整性哈希不匹配')
      if (!reviewLabels[report.status]) return invalid('报告状态无效')
      return report
    }
    function reviewLabel(review) { return review ? reviewLabels[review.status] || '无效' : '未提交' }

    function sessionFacts(row) {
      const values = row?.projectionValues
      const todos = values?.todos
      // The `goal` projection's wire value is `{ goal: { objective, … }, roundsStarted, … }`,
      // while a raw Host state wraps that one more level. Walking down instead of
      // guessing the exact depth is what makes this survive either shape.
      const objectiveOf = (value) => {
        let node = value
        for (let depth = 0; depth < 5 && node; depth += 1) {
          if (typeof node === 'string') return node.trim()
          if (typeof node !== 'object') return ''
          if (typeof node.objective === 'string' && node.objective.trim()) return node.objective.trim()
          node = node.goal ?? node.current
        }
        return ''
      }
      const goal = objectiveOf(values?.goal)
      const coach = values?.coachTask && typeof values.coachTask === 'object' ? values.coachTask : null
      const listed = Array.isArray(todos) ? todos.filter((item) => item && typeof item === 'object' && cleanStepText(item.content)) : null
      const progress = listed
        ? { state: 'listed', total: listed.length, done: listed.filter((item) => item.status === 'completed').length }
        : todos === null ? { state: 'none', total: 0, done: 0 } : { state: 'unloaded', total: 0, done: 0 }
      return { goal: typeof goal === 'string' && goal ? goal : '', todos: listed, progress, coach, review: reviewOf(coach), next: nextStepOf(listed ?? todos, goal) }
    }
    function progressLabel(progress) {
      if (progress.state === 'listed') return `本轮待办 ${progress.done}/${progress.total}`
      return progress.state === 'none' ? '本轮未列出待办' : '待办未加载'
    }

    function Overview({ rows, ready, onOpen }) {
      return h('div', null,
        h('p', { className: 'aac-note' }, '一个会话对应一个任务。下面是 DSH 的会话列表；进度是该会话 AI 本轮自报的待办，不等于独立验收。点任意一行查看这个会话的完整报告。'),
        h('section', { className: 'aac-card' },
          h('div', { className: 'aac-card-head' }, h('h2', null, '会话任务'), h('span', null, ready ? `${rows.length} 个` : '同步中或连接不可用')),
          rows.length
            ? h('div', { className: 'aac-list' }, rows.map((row) => {
              const facts = sessionFacts(row)
              const label = facts.goal || row.displayTitle || (row.blank ? '尚未输入目标' : '未命名会话')
              return h('button', { className: 'aac-row', type: 'button', key: row.id, onClick: () => onOpen(row.id) },
                h('div', { className: 'aac-row-top' },
                  h('span', { className: 'aac-row-title' }, label),
                  h('span', { className: 'aac-row-tag' }, row.running ? '最近报告：运行中' : row.blank ? '等待输入' : '最近报告：空闲')),
                h('div', { className: 'aac-row-sum' },
                  h('span', null, progressLabel(facts.progress)),
                  facts.next.kind === 'continue' ? h('span', { className: 'doing' }, `进行中：${facts.next.text}`) : null,
                  h('span', null, `独立验收：${reviewLabel(facts.review)}`)))
            }))
            : h('div', { className: 'aac-empty' }, ready ? '暂无会话，新建会话并输入目标即可开始。' : '会话数据未就绪，请检查连接或稍后重试。')),
        h('p', { className: 'aac-note' }, '「本轮未列出待办」表示 AI 本轮没有记录步骤，「待办未加载」表示进度数据尚未同步。验收通过只会来自独立评审。'))
    }

    function ContractCard({ contract, review }) {
      if (!contract) {
        return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
          h('div', { className: 'aac-card-head' }, h('h2', null, '契约'), h('span', null, '尚未生成')),
          h('div', { className: 'aac-list' },
            h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '这个会话还没有生成契约。把下面这句发到会话里就会生成：'),
            h('p', { className: 'aac-note', style: { margin: '2px 8px', padding: '8px 10px', background: 'var(--aac-soft)', borderRadius: '6px' } }, '用 coach_task_contract 生成本任务的契约。')))
      }
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '契约'), h('span', null, `${contract.categoryLabel} · ${contract.stages.length} 阶段 / ${contract.gates.length} Gate`)),
        h('div', { className: 'aac-list' },
          h('p', { className: 'aac-note', style: { padding: '6px 8px' } }, `Gate 验收：${reviewLabel(review)}${review && Number.isFinite(review.total) ? ` · ${review.passed}/${review.total} 通过` : ''}`),
          review?.summary ? h('p', { className: 'aac-note', style: { padding: '0 8px' } }, review.summary) : null,
          review?.errors?.length ? h('p', { className: 'aac-note', style: { padding: '0 8px' } }, `错误：${review.errors.join('；')}`) : null,
          h('div', { style: { padding: '6px 8px' } }, h('div', { className: 'aac-step-sub' }, '阶段'), contract.stages.map((stage) => h('div', { className: 'aac-step', key: `s-${stage.order}` },
            h('span', { className: 'aac-idx' }, stage.order),
            h('div', null, h('span', { className: 'aac-step-name' }, stage.title)),
            h('span', { className: 'aac-tag' }, '待证据')))),
          h('div', { style: { padding: '6px 8px' } }, h('div', { className: 'aac-step-sub' }, '独立 Gate（每个都需要可复核证据）'), contract.gates.map((gate) => {
            const result = review?.results?.find((item) => item.gateId === gate.id)
            const status = result?.status || (review?.status === 'invalid' ? 'invalid' : null)
            return h('div', { className: 'aac-step', key: `g-${gate.id}` },
              h('span', { className: 'aac-idx' }, status === 'pass' ? '✓' : status ? '!' : '◻'),
              h('div', null,
                h('span', { className: 'aac-step-name' }, `${gate.id} · ${gate.title}`),
                h('span', { className: 'aac-step-sub' }, `需要：${gate.evidence}`),
                result?.evidence ? h('span', { className: 'aac-step-sub' }, `证据：${result.evidence}`) : null,
                result?.evidenceRef ? h('span', { className: 'aac-step-sub' }, `证据引用：${result.evidenceRef}`) : null,
                result?.source ? h('span', { className: 'aac-step-sub' }, `来源：${result.source}`) : null,
                result?.command ? h('span', { className: 'aac-step-sub' }, `命令：${result.command}`) : null,
                result?.error ? h('span', { className: 'aac-step-sub' }, `错误：${result.error}`) : null),
              h('span', { className: 'aac-tag' }, status ? reviewLabels[status] || '无效' : '未提交'))
          }))))
    }

    function ArenaCard({ arena }) {
      if (!arena) {
        return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
          h('div', { className: 'aac-card-head' }, h('h2', null, '竞技记录'), h('span', null, '尚未运行')),
          h('div', { className: 'aac-list' },
            h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '还没有竞技记录。需要至少两个由模型独立产出的候选，并提供裁判模型；没有裁判时不会淘汰，也不会产生胜者。')))
      }
      const tone = arena.status === 'decided' ? ' on' : ''
      const line = arena.status === 'decided'
        ? `胜者「${arena.bestAgent}」在第 ${arena.decidedAt || '?'} 代由裁判评出（${arena.bestScore}）`
        : arena.status === 'degraded' ? arena.directionOnly ? '裁判已完成方向排名，但采用门槛未通过：不能作为可交付结论' : '没有有效的裁判评分：只给出本地参考分，未淘汰、未产生胜者'
          : '候选不足或无效：未进行评分'
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '竞技记录'), h('span', { className: `aac-tag${tone}` }, arena.status)),
        h('div', { className: 'aac-list' },
          h('div', { className: 'aac-step' },
            h('span', { className: 'aac-idx' }, arena.status === 'decided' ? '✓' : '!'),
            h('div', null, h('span', { className: 'aac-step-name' }, line), h('span', { className: 'aac-step-sub' }, `评估 ${arena.rounds} 代 · 裁判模式 ${arena.judgeMode} · 淘汰 ${arena.eliminated} · 变异 ${arena.mutations}`)),
            h('span', { className: 'aac-tag' }, '记录')),
          arena.note ? h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, `原因：${arena.note}`) : null,
          h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '竞技结论只是方向选择，不是可交付成品；方案仍需执行并通过独立 Gate。')))
    }

    // Human judging. The client cannot call this plugin's tools, so the panel does
    // the one thing it honestly can: it composes the exact instruction and copies
    // it, and the agent records it with coach_record_decision. Nothing is sent.
    // Records accumulate across arena runs, so anything that compares candidates
    // must be scoped to one run: ranking a 39 from a no-judge round against a 100
    // from a judged round would be a comparison that never happened.
    function latestRun(decisions) {
      const runs = (Array.isArray(decisions) ? decisions : []).map((item) => item?.run).filter((run) => Number.isFinite(run))
      return runs.length ? Math.max(...runs) : null
    }
    function sameRun(items, run) {
      const list = Array.isArray(items) ? items : []
      if (run === null) return []
      return list.filter((item) => item?.run === run)
    }

    function JudgingCard({ arena, decisions, sessions, rankedCandidates }) {
      const candidates = Array.isArray(rankedCandidates) ? rankedCandidates : Array.isArray(decisions) && decisions.length
        ? [...new Map(sameRun(decisions, arena?.runId || latestRun(decisions)).filter((item) => item.kind === 'judge' && item.agent).map((item) => [item.agent, item])).values()]
          .map((item) => ({ agent: item.agent, score: item.score, reason: item.reason, thinking: item.thinking }))
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        : []
      const [copied, setCopied] = useState('')
      if (!candidates.length) {
        return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
          h('div', { className: 'aac-card-head' }, h('h2', null, '人工评判'), h('span', null, '没有候选可评判')),
          h('div', { className: 'aac-list' }, h('p', { className: 'aac-note', style: { margin: '2px 8px' } },
            Array.isArray(decisions) && decisions.length
              ? latestRun(decisions) === null
                ? '旧记录没有运行标识，无法确认同场候选，不能合并排名或选拔；历史记录仍保留在抉择链路。'
                : '最近一次竞技没有有效的裁判候选；参考分不能冒充裁判评分。'
              : '先跑一次竞技，候选才会出现在这里。')))
      }
      const command = (agent, action) => `请用 coach_record_decision 记录一次人工抉择：kind=human，agent=${agent}，reason=${action === 'retire' ? '人工淘汰' : '人工选中'}（我的人工决定），score=（我给你打分），thinking=（我的理由）。记录后不要执行任何代码。`
      const copy = (text, marker) => {
        try {
          if (typeof document !== 'undefined') {
            const area = document.createElement('textarea')
            area.value = text
            document.body.appendChild(area)
            area.select()
            const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false
            document.body.removeChild(area)
            setCopied(ok ? marker : `${marker}:请手动复制`)
            return
          }
        } catch { /* fall through to the manual hint */ }
        setCopied(`${marker}:请手动复制`)
      }
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '人工评判'), h('span', null, '你先选，AI 负责记录与执行')),
        h('div', { className: 'aac-list' },
          h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '点「选它」会把一条评判指令复制到剪贴板，粘到会话里发出即可；AI 会用 coach_record_decision 记下，并与裁判判定分开保存。'),
          candidates.map((candidate) => h('div', { className: 'aac-step', key: candidate.agent },
            h('span', { className: 'aac-idx' }, candidate.score === null || candidate.score === undefined ? '·' : candidate.score),
            h('div', null, h('span', { className: 'aac-step-name' }, candidate.agent), h('span', { className: 'aac-step-sub' }, candidate.reason || '')),
            h('span', { className: 'aac-tag' }, '候选'))),
          h('div', { className: 'aac-acts', style: { padding: '6px 8px', flexWrap: 'wrap' } },
            candidates.slice(0, 3).map((candidate) => h('button', {
              className: 'aac-btn', type: 'button', key: `pick-${candidate.agent}`,
              onClick: () => copy(command(candidate.agent, 'pick'), `已复制「选它：${candidate.agent}」`),
            }, `选它：${candidate.agent}`))),
          h('div', { className: 'aac-acts', style: { padding: '0 8px 6px', flexWrap: 'wrap' } },
            candidates.slice(0, 3).map((candidate) => h('button', {
              className: 'aac-btn', type: 'button', key: `retire-${candidate.agent}`,
              onClick: () => copy(command(candidate.agent, 'retire'), `已复制「淘汰：${candidate.agent}」`),
            }, `淘汰：${candidate.agent}`))),
          copied ? h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, copied) : null,
          (!arena || arena.status !== 'decided')
            ? h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '注意：这次竞技没有产生可采用胜者，人工选择只能作为方向记录，仍要通过独立 Gate。')
            : null))
    }

    function DecisionsCard({ decisions, agents, metrics }) {
      const list = Array.isArray(decisions) ? decisions.slice().reverse() : []
      const kindLabel = { judge: '裁判判定', reference: '参考分（未评判）', human: '人工抉择', spawn: '历史变异声明（非运行回执）', mutation: '文本变异（未执行）', 'comparison-invalid': '比较无效', retire: '淘汰记录' }
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' },
          h('h2', null, '抉择链路'),
          h('span', null, metrics ? `${metrics.rounds || 0} 代 · 裁判调用 ${metrics.judgeCalls || 0} · token ${metrics.tokens === null || metrics.tokens === undefined ? '未提供' : metrics.tokens}${(() => { const hasRun = (run) => Number.isFinite(run) || typeof run === 'string' && Boolean(run.trim()); const runs = new Set(list.map((item) => item.run).filter(hasRun)); const legacy = list.some((item) => !hasRun(item.run)); return `${runs.size > 1 ? ` · 跨 ${runs.size} 次已标识竞技` : ''}${legacy ? ' · 含历史未归属记录' : ''}` })()}` : `${list.length} 条`)),
        list.length
          ? h('div', { className: 'aac-list' }, list.map((item, index) => h('div', { className: 'aac-step', key: `d-${index}` },
            h('span', { className: 'aac-idx' }, item.kind === 'human' ? '人' : item.kind === 'spawn' ? '＋' : item.kind === 'retire' ? '−' : item.kind === 'reference' ? '参' : '评'),
            h('div', null,
              h('span', { className: 'aac-step-name' }, `${kindLabel[item.kind] || item.kind}${item.agent ? `：${item.agent}` : ''}${item.score === null || item.score === undefined ? '' : ` · ${item.score}`}`),
              h('span', { className: 'aac-step-sub' }, item.reason || ''),
              item.pair ? h('span', { className: 'aac-step-sub' }, `比较：${item.pair.join(' / ')}`) : null,
              item.candidateHash ? h('span', { className: 'aac-step-sub' }, `候选版本：${item.candidateHash}`) : null,
              typeof item.run === 'string' ? h('span', { className: 'aac-step-sub' }, `场次：${item.run}`) : null,
              item.thinking ? h('span', { className: 'aac-step-sub' }, `思路：${item.thinking}`) : null),
            h('span', { className: 'aac-tag' }, item.at ? `第 ${item.at} 代` : '记录'))))
          : h('div', { className: 'aac-empty' }, '还没有抉择记录。跑一次竞技，或让我把你的选择记下来（coach_record_decision）。'),
        Array.isArray(agents) && agents.length
          ? h('div', { className: 'aac-list' }, h('div', { className: 'aac-step-sub', style: { padding: '4px 8px' } }, latestRun(agents) === null ? '候选文本记录（历史运行未归属）' : '候选文本记录（最近一次竞技）'),
            [...new Map((latestRun(agents) === null ? agents : sameRun(agents, latestRun(agents))).map((agent) => [`${agent.run ?? ''}-${agent.id}`, agent])).values()]
              .map((agent, index) => h('div', { className: 'aac-step', key: `${agent.run ?? ''}-${agent.id}-${index}` },
                h('span', { className: 'aac-idx' }, agent.status === 'done' ? '✓' : '·'),
                h('div', null, h('span', { className: 'aac-step-name' }, agent.id), h('span', { className: 'aac-step-sub' }, `${agent.role}${agent.parentId ? ` · 父代 ${agent.parentId}` : ''}${agent.note ? ` · ${agent.note}` : ''}`)),
                h('span', { className: 'aac-tag' + (agent.status === 'done' ? ' on' : '') }, agent.status === 'done' ? '被采纳' : '候选记录'))))
          : null)
    }

    function selectArenaRun(runs, id) {
      const list = Array.isArray(runs) ? runs.filter(run => run && typeof run.runId === 'string') : []
      return list.find(run => run.runId === id) || list.at(-1) || null
    }
    function RunHistoryCard({ runs, selected, onSelect }) {
      if (!Array.isArray(runs) || !runs.length) return null
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '竞技场次历史'), h('span', null, `${runs.length} 场`)),
        h('div', { className: 'aac-list' },
          h('p', { className: 'aac-note' }, '切换只查看所选场次，不把不同比赛分数合并，也不改变当前任务的 Gate 验收。'),
          runs.slice().reverse().map(run => h('button', { type: 'button', className: 'aac-row', key: run.runId, 'aria-pressed': selected === run.runId, onClick: () => onSelect(run.runId) },
            h('span', { className: 'aac-row-title' }, `${run.runId} · ${run.goal}`),
            h('span', { className: 'aac-row-sum' }, `${run.status} · ${run.history.length} 代 · ${run.initialCandidates.length} 个初始候选 · 裁判调用 ${run.metrics.judgeCalls}`)))))
    }
    function CandidateText({ candidate }) {
      return h('details', { style: { padding: '6px 8px' } },
        h('summary', null, `${candidate.agent} (${candidate.id}) · 版本 ${candidate.versionHash.slice(0, 12)}${candidate.judged === false ? ' · 未评分' : ''}`),
        h('p', { className: 'aac-note', style: { overflowWrap: 'anywhere' } }, `完整版本：${candidate.versionHash} · 父代 ${candidate.parentId || '无/未明确'}`),
        h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '12px' } }, candidate.output),
        h('p', { className: 'aac-note' }, `证据声明（不等于已核验）：${candidate.evidence.join('；') || '无'}`))
    }
    function ArenaRunCard({ run }) {
      if (!run) return null
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '完整场次与裁判依据'), h('span', null, run.runId)),
        h('div', { className: 'aac-list' },
          h('p', { className: 'aac-note', style: { overflowWrap: 'anywhere' } }, `场次哈希 ${run.integrity.hash} · 契约 ${run.contractId || '未提交'} · ${run.contractHash || '无契约哈希'}`),
          h('p', { className: 'aac-note' }, '下列为候选文本与裁判记录，文本变异没有启动学员。实际工程执行需要另行授权和真实运行回执。'),
          h('p', { className: 'aac-note' }, `可采用候选：${run.adoptedWinner?.id || '无'}；方向候选：${run.directionWinner?.id || '无'}；token ${run.metrics.tokens ?? '未提供'}`),
          h('h3', { style: { fontSize: '12px' } }, '初始候选原文与版本'),
          run.initialCandidates.map((candidate, index) => h(CandidateText, { candidate, key: `${candidate.id}-${index}` })),
          run.history.map(round => h('details', { open: true, key: round.generation, style: { padding: '8px', borderTop: '1px solid var(--aac-line)' } },
            h('summary', null, `第 ${round.generation} 代 · ${round.judge} · ${round.comparisons.length} 对比较 · ${round.comparisonComplete ? '比较完整' : '比较未完整通过'}`),
            h('h3', { style: { fontSize: '12px' } }, '本代候选与加权排名'),
            round.rankings.map(rank => h('p', { className: 'aac-note', key: rank.id }, `${rank.agent} (${rank.id}) · ${rank.score} · ${rank.scoreMethod} · ${Object.entries(rank.dimensions || {}).map(([key, value]) => `${key}=${value}`).join(' ')}${rank.vetoReason ? ` · 否决 ${rank.vetoReason}` : ''}`)),
            round.candidates.map(candidate => h(CandidateText, { candidate, key: candidate.id })),
            h('h3', { style: { fontSize: '12px' } }, '逐对实际理由与引用'),
            round.comparisons.map((comparison, index) => h('details', { key: index, style: { padding: '6px 8px' } },
              h('summary', null, `${comparison.pair.join(' / ')} · ${comparison.supported ? `裁判选择 ${comparison.winner}` : '比较无效'}`),
              h('p', { className: 'aac-note', style: { overflowWrap: 'anywhere' } }, `比较版本：${comparison.versions.join(' / ')}`),
              h('p', null, comparison.reason),
              h('p', { className: 'aac-note' }, `维度判断：${JSON.stringify(comparison.dimensions)}`),
              comparison.citations.map((citation, at) => h('blockquote', { key: at, style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, `来源 ${citation.owners.join(', ')}：${citation.quote}`)),
              comparison.attempts.map((attempt, at) => h('details', { key: at }, h('summary', null, `原始回复 ${at + 1} · ${attempt.finishReason || '结束原因未提供'}`), h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, attempt.text))))),
            h('h3', { style: { fontSize: '12px' } }, '本代淘汰与文本变异'),
            round.eliminated.map((item, index) => h('p', { className: 'aac-note', key: `retire-${index}` }, `${item.id}：${item.reason}`)),
            round.mutations.map(item => h('div', { key: item.id }, h('p', { className: 'aac-note' }, `文本变异（未执行）：${item.mutation || '策略未提供'}`), h(CandidateText, { candidate: item }))),
            round.mutationSkippedReason ? h('p', { className: 'aac-note' }, `未变异原因：${round.mutationSkippedReason}`) : null)),
          h('h3', { style: { fontSize: '12px' } }, '最终候选文本'),
          run.finalPopulation.map(candidate => h(CandidateText, { candidate, key: candidate.id })),
          h('details', null, h('summary', null, '完整场次 JSON（包括报告绑定、配置与度量）'), h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '11px' } }, JSON.stringify(run, null, 2)))))
    }

    function Report({ row, onBack, onOpen }) {
      const facts = sessionFacts(row)
      const label = facts.goal || row.displayTitle || '未命名会话'
      const [selectedRunId, setSelectedRunId] = useState(null)
      const run = selectArenaRun(facts.coach?.runs, selectedRunId)
      const frame = run?.history.at(-1)
      const rankedCandidates = run ? frame?.judge === 'strong-model' ? frame.rankings.map(rank => ({ agent: rank.agent, score: rank.score, reason: rank.vetoReason ? `引用否决：${rank.vetoReason}` : frame.comparisons.filter(comparison => comparison.pair.includes(rank.id)).map(comparison => comparison.reason).join('；') })) : [] : null
      return h('div', null,
        // The header already carries the back control; a second one duplicated it.
        h('h2', { className: 'aac-title', style: { marginTop: 0 } }, label),
        // What this page actually read from the session projection. Without it, an
        // empty section cannot be told apart from data that never arrived.
        h('p', { className: 'aac-sub' }, `数据来源：本会话投影 · 契约 ${facts.coach?.contract ? `${facts.coach.contract.stages.length} 阶段/${facts.coach.contract.gates.length} Gate` : '无'} · 竞技 ${facts.coach?.arena ? facts.coach.arena.status : '无'} · 抉择 ${Array.isArray(facts.coach?.decisions) ? facts.coach.decisions.length : 0} 条`),
        // Clicking the session opens that conversation: the report is a view of the
        // session, so getting back to the conversation must take one click.
        h('p', { className: 'aac-sub' },
          h('button', { className: 'aac-link', type: 'button', title: '回到这个会话的对话', onClick: () => onOpen(row.id) }, `打开对话 · Session ${row.id}`)),
        h('div', { className: 'aac-stats' },
          h('div', { className: 'aac-stat' }, h('small', null, '本轮待办'), h('b', null, facts.progress.state === 'listed' ? `${facts.progress.done} / ${facts.progress.total}` : progressLabel(facts.progress))),
          h('div', { className: 'aac-stat' }, h('small', null, '会话状态'), h('b', null, row.running ? '最近报告：运行中' : row.blank ? '等待输入' : '最近报告：空闲')),
          h('div', { className: 'aac-stat' }, h('small', null, '独立验收'), h('b', null, reviewLabel(facts.review)))),
        h('div', { className: 'aac-guide' },
          h('small', null, '教练建议的下一步'),
          h('p', { className: 'aac-guide-step' }, facts.next.text || '暂无'),
          h('p', { className: 'aac-guide-hint' }, facts.next.hint)),
        h('section', { className: 'aac-card' },
          h('div', { className: 'aac-card-head' }, h('h2', null, '这一步的过程'), h('span', null, facts.todos ? `${facts.todos.length} 步` : progressLabel(facts.progress))),
          facts.todos && facts.todos.length
            ? h('div', { className: 'aac-list' }, facts.todos.map((item, index) => h('div', { className: 'aac-step', 'data-state': item.status, key: `${row.id}-${index}` },
              h('span', { className: 'aac-idx' }, item.status === 'completed' ? '✓' : index + 1),
              h('div', null, h('span', { className: 'aac-step-name' }, cleanStepText(item.content)), h('span', { className: 'aac-step-sub' }, item.status === 'in_progress' ? 'AI 报告：进行中' : item.status === 'completed' ? 'AI 报告：已完成，待独立验收' : 'AI 报告：待开始')),
              h('span', { className: 'aac-tag' + (item.status === 'in_progress' ? ' on' : '') }, item.status === 'in_progress' ? '进行中' : item.status === 'completed' ? '待验收' : '待开始'))))
            : h('div', { className: 'aac-empty' }, facts.progress.state === 'unloaded' ? '这个会话的进度数据尚未同步。' : '本轮 AI 还没有记录步骤。')),
        h(ContractCard, { contract: facts.coach?.contract || null, review: facts.review }),
        h(RunHistoryCard, { runs: facts.coach?.runs, selected: run?.runId, onSelect: setSelectedRunId }),
        h(ArenaCard, { arena: run?.arena || facts.coach?.arena || null }),
        h(ArenaRunCard, { run }),
        h(DecisionsCard, { decisions: run?.decisions || facts.coach?.decisions, agents: run ? [] : facts.coach?.agents, metrics: run?.metrics || facts.coach?.metrics }),
        h(JudgingCard, { arena: run?.arena || facts.coach?.arena || null, decisions: run?.decisions || facts.coach?.decisions, rankedCandidates }),
        h('div', { className: 'aac-rule' }, '进度与阶段都是 AI 自报，不等于验收通过；契约里的每个 Gate 都需要真实证据。'),
        h('div', { className: 'aac-foot' }, `Session ${row.id}`))
    }

    const noopSubscribe = () => () => {}
    const emptySnapshot = () => undefined
    function observeProjectionSources(sessions, id, ready, failed) {
      let reference = null
      let active = true
      try {
        reference = sessions.retain(id, { source: 'controllerOperation' })
        const initialRead = typeof sessions.refreshProjections === 'function' ? sessions.refreshProjections(id) : Promise.resolve()
        Promise.all([reference.ready, initialRead]).then(([binding]) => {
          if (!active) return
          try {
            const projections = (binding || reference.binding)?.session?.projections
            if (!projections || typeof projections.faceOf !== 'function') throw new Error('会话没有实时投影通道')
            ready({ id, faces: Object.fromEntries(['coachTask', 'goal', 'todos'].map((key) => [key, projections.faceOf(key)])) })
          } catch (error) { failed(error) }
        }, (error) => { if (active) failed(error) })
      } catch (error) { failed(error) }
      return () => { active = false; reference?.release() }
    }
    function liveProjectionRow(row, faces, values) {
      const projectionValues = { ...(row.projectionValues || {}) }
      for (const key of ['coachTask', 'goal', 'todos']) {
        if (faces?.[key] && values[key] !== undefined) projectionValues[key] = values[key]
      }
      return { ...row, projectionValues }
    }
    function useProjectionSnapshot(face) {
      return useSyncExternalStore(face ? (listener) => face.subscribe(listener) : noopSubscribe, face ? () => face.getSnapshot() : emptySnapshot, emptySnapshot)
    }
    function LiveReport({ row, onBack, onOpen }) {
      // The list is only a metadata/initial snapshot. A retained Session face is
      // the authoritative changing projection source for an open report.
      if (typeof useEffect !== 'function' || typeof useSyncExternalStore !== 'function') return h(Report, { row, onBack, onOpen })
      const [live, setLive] = useState({ id: null, faces: null, error: null })
      useEffect(() => {
        if (!sessionsBridge || typeof sessionsBridge.retain !== 'function') {
          setLive({ id: row.id, faces: null, error: '实时投影服务未连接；当前仅为列表快照' })
          return undefined
        }
        setLive({ id: row.id, faces: null, error: null })
        return observeProjectionSources(sessionsBridge, row.id,
          (value) => setLive({ ...value, error: null }),
          (error) => setLive({ id: row.id, faces: null, error: error?.message || String(error) }))
      }, [row.id])
      const faces = live.id === row.id ? live.faces : null
      const values = { coachTask: useProjectionSnapshot(faces?.coachTask), goal: useProjectionSnapshot(faces?.goal), todos: useProjectionSnapshot(faces?.todos) }
      const current = liveProjectionRow(row, faces, values)
      const seq = values.coachTask?.updatedSeq
      return h('div', null,
        h('p', { className: 'aac-note' }, live.id === row.id && live.error ? `实时同步失败：${live.error}` : faces ? values.coachTask === undefined ? '实时投影已订阅，等待数据；暂显示列表快照' : `实时投影已订阅${Number.isFinite(seq) ? ` · 记录事件 #${seq}` : ''}` : '实时投影连接中；暂显示列表快照'),
        h(Report, { row: current, onBack, onOpen }))
    }

    function App({ useSessions, useWorkspaces }) {
      const snapshot = typeof useSessions === 'function' ? useSessions((state) => state) : null
      const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((state) => state) : null
      const [selectedId, setSelectedId] = useState(null)
      const ids = Array.isArray(snapshot?.ids) ? snapshot.ids : []
      const archived = new Set(workspaces?.archivedSessionIds || [])
      const currentId = Object.values(snapshot?.byId || {}).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)?.id
      const rows = workspaces?.phase === 'ready'
        ? ids.map((id) => snapshot.byId?.[id]).filter((row) => row && row.origin !== 'subagent' && !archived.has(row.id) && (!row.blank || row.id === currentId))
        : []
      const ready = snapshot?.phase === 'ready' && workspaces?.phase === 'ready'
      const selected = selectedId ? rows.find((row) => row.id === selectedId) : null
      return h('main', { className: 'aac-root' }, h('div', { className: 'aac-shell' },
        h('header', { className: 'aac-top' },
          h('div', null,
            h('div', { className: 'aac-kicker' }, selected ? 'SESSION REPORT' : 'SESSION OVERVIEW'),
            h('h1', { className: 'aac-title' }, selected ? '会话整体报告' : 'AI 教练 · 会话总览')),
          // No back control on the overview: a permanently disabled button is noise.
          selected ? h('div', { className: 'aac-acts' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => setSelectedId(null) }, '← 返回大盘')) : null),
        selected ? h(LiveReport, { row: selected, onBack: () => setSelectedId(null), onOpen: (id) => { if (typeof openSessionBridge === 'function') openSessionBridge(id) } }) : h(Overview, { rows, ready, onOpen: setSelectedId })))
    }

    // Entry points: the left sidebar panel (main column) and the Session header
    // button. The header button switches the main column to this panel, which is
    // the one navigation the client service catalog actually exposes.
    function CoachHeaderButton() {
      return h('button', { className: 'aac-open', type: 'button', title: '在主区打开 AI 教练', onClick: () => { if (typeof selectPanel === 'function') selectPanel(PANEL_ID) } }, '✦ AI 教练')
    }

    let selectPanel = null
    let openSessionBridge = null
    let sessionsBridge = null
    let cssInjected = false
    function injectCss() { if (cssInjected || typeof document === 'undefined') return; const style = document.createElement('style'); style.setAttribute('data-dsh-ai-agent-coach', ''); style.textContent = CSS; document.head.appendChild(style); cssInjected = true }
    const name = NAME
    const inject = ['slots', 'layout', 'uiWorkspace', 'sessions']
    function apply(ctx) {
      // The client service catalog documents these as `ctx.layout` / `ctx.uiWorkspace`,
      // which means they are injected services: declaring them in `inject` is what
      // makes them reachable. `ctx.get` alone found nothing, so the header button
      // rendered and did nothing.
      const layout = ctx?.layout || ctx?.get?.('layout') || null
      selectPanel = typeof layout?.selectPanel === 'function' ? layout.selectPanel.bind(layout) : null
      const workspace = ctx?.uiWorkspace || ctx?.get?.('uiWorkspace') || null
      openSessionBridge = typeof workspace?.openSession === 'function' ? workspace.openSession.bind(workspace) : null
      sessionsBridge = ctx?.sessions || ctx?.get?.('sessions') || null
      injectCss()
      if (!ctx?.slots?.inject || !ctx?.slots?.register) return
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, (props = {}) => h(App, { useSessions: props.useSessions, useWorkspaces: props.useWorkspaces })))
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 12, label: 'AI 教练' }, (owner = {}) => h('span', { className: 'aac-mark', 'aria-hidden': 'true' }, '✦')))
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'ai-agent-coach-open', order: -5 }, (props = {}) => h(UserSessionOnly, { sessionId: props.sessionId || props.session?.sessionId, useSessions: props.useSessions }, h(CoachHeaderButton))))
    }
    module.exports = { name, inject, apply }
    // Exposed for the render tests so the guidance rule and the two views are
    // checked directly, without needing a live React state machine.
    if (typeof globalThis === 'object') globalThis.__DSH_COACH_TEST_HOOKS__ = { nextStepOf, sessionFacts, Overview, Report, LiveReport, observeProjectionSources, liveProjectionRow, RunHistoryCard, ArenaRunCard, selectArenaRun, JudgingCard, DecisionsCard }
    return module.exports
  }
})
