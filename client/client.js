window.__ModuleLoader__.load({
  id: 'dsh-ai-agent-coach',
  factory: (require) => {
    const module = { exports: {} }
    const React = require('react')
    const { createElement: h, useState, useRef, useEffect, useSyncExternalStore } = React

    const NAME = 'dsh-ai-agent-coach'
    const PANEL_ID = 'ai-agent-coach'
    const CLIENT_REVISION = 'native-human-r1'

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
    const reviewLabels = { pass: '结构检查通过', fail: '结构检查失败', blocked: '阻塞', invalid: '无效' }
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
              return h('button', { className: 'aac-row', type: 'button', key: row.id, 'data-session-id': row.id, onClick: () => onOpen(row.id) },
                h('div', { className: 'aac-row-top' },
                  h('span', { className: 'aac-row-title' }, label),
                  h('span', { className: 'aac-row-tag' }, row.running ? '最近报告：运行中' : row.blank ? '等待输入' : '最近报告：空闲')),
                h('div', { className: 'aac-row-sum' },
                  h('span', null, progressLabel(facts.progress)),
                  facts.next.kind === 'continue' ? h('span', { className: 'doing' }, `进行中：${facts.next.text}`) : null,
                  h('span', null, `Gate记录：${reviewLabel(facts.review)} · 独立验收：未验证`)))
            }))
            : h('div', { className: 'aac-empty' }, ready ? '暂无会话，新建会话并输入目标即可开始。' : '会话数据未就绪，请检查连接或稍后重试。')),
        h('p', { className: 'aac-note' }, '「本轮未列出待办」表示 AI 本轮没有记录步骤，「待办未加载」表示进度数据尚未同步。Gate记录只反映结构检查；原始证据与独立评审仍需另行核实。'))
    }

    function ContractCard({ contract, review, stageState }) {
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
          h('p', { className: 'aac-note', style: { padding: '6px 8px' } }, `Gate记录状态：${reviewLabel(review)}${review && Number.isFinite(review.total) ? ` · ${review.passed}/${review.total} 通过` : ''}`),
          review?.summary ? h('p', { className: 'aac-note', style: { padding: '0 8px' } }, review.summary) : null,
          review?.errors?.length ? h('p', { className: 'aac-note', style: { padding: '0 8px' } }, `错误：${review.errors.join('；')}`) : null,
          h('div', { style: { padding: '6px 8px' } }, h('div', { className: 'aac-step-sub' }, '阶段'), contract.stages.map((stage) => h('div', { className: 'aac-step', key: `s-${stage.order}` },
            h('span', { className: 'aac-idx' }, stage.order),
            h('div', null, h('span', { className: 'aac-step-name' }, `${stage.id ? `${stage.id} · ` : ''}${stage.title}`), h('span', { className: 'aac-step-sub' }, stageState?.stages?.find(item => item.id === stage.id)?.note || ''), h('span', { className: 'aac-step-sub' }, stageState?.stages?.find(item => item.id === stage.id)?.evidenceRef ? `阶段证据：${stageState.stages.find(item => item.id === stage.id).evidenceRef}` : '')),
            h('span', { className: 'aac-tag' }, ({ pending: '待证据', in_progress: '执行者报告：进行中', 'awaiting-review': '已报告，待核验', blocked: '阻塞', failed: '失败', 'gate-recorded': 'Gate结果已记录（非独立核实）' })[stageState?.stages?.find(item => item.id === stage.id)?.status] || '待证据')))),
          h('div', { style: { padding: '6px 8px' } }, h('div', { className: 'aac-step-sub' }, 'Gate结构检查记录（原始证据仍需独立核验）'), contract.gates.map((gate) => {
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

    function StageReportsCard({ reports }) {
      if (!Array.isArray(reports) || !reports.length) return null
      const labels = { in_progress: '进行中', reported: '已报告待核验', blocked: '阻塞', failed: '失败' }
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '阶段执行记录'), h('span', null, `${reports.length} 条 · 非独立验收`)),
        h('div', { className: 'aac-list' }, reports.map(report => h('div', { className: 'aac-step', key: report.id },
          h('span', { className: 'aac-idx' }, '记'),
          h('div', null, h('span', { className: 'aac-step-name' }, `${report.stageId} · ${labels[report.status] || '无效'}`),
            h('span', { className: 'aac-step-sub' }, report.note),
            h('span', { className: 'aac-step-sub' }, `证据：${report.evidenceRef || '未提交'}`),
            h('span', { className: 'aac-step-sub' }, `契约版本：${report.contractHash}`),
            h('span', { className: 'aac-step-sub' }, `来源：${report.source?.toolName || '未知'} · 调用 ${report.source?.callId || '未知'} · 事件 #${report.source?.resultSeq ?? '?'}`)),
          h('span', { className: 'aac-tag' }, '执行者报告')))))
    }

    function ArenaControlCard({ arena, run }) {
      const [policy, setPolicy] = useState('human')
      const [candidateCount, setCandidateCount] = useState('3')
      const [rounds, setRounds] = useState('1')
      const [message, setMessage] = useState('')
      const submit = event => { event?.preventDefault?.(); setMessage('策略已记录为本地选择；启动候选与裁判需要真实 Host 模型路由，未自动调用模型。') }
      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '竞技控制台'), h('span', null, policy === 'human' ? '人工决策（默认）' : policy === 'automatic' ? '自动决策（需确认）' : '只排名')),
        h('form', { className: 'aac-list', onSubmit: submit },
          h('label', null, '决策模式', h('select', { value: policy, onChange: event => setPolicy(event?.target?.value ?? 'human') }, h('option', { value: 'human' }, '人工决策（推荐）'), h('option', { value: 'automatic' }, '自动决策（需二次确认）'), h('option', { value: 'ranking' }, '只排名，不淘汰'))),
          h('label', null, '候选数量', h('input', { type: 'number', min: 2, max: 5, value: candidateCount, onChange: event => setCandidateCount(event?.target?.value ?? '3') })),
          h('label', null, '竞技轮数', h('input', { type: 'number', min: 1, max: 8, value: rounds, onChange: event => setRounds(event?.target?.value ?? '1') })),
          h('p', { className: 'aac-note' }, run ? `当前场次：${run.runId}；启动新场次需唯一 runId。` : '当前没有完整场次；需要真实候选、judgeRoute 和当前契约后才能启动。'),
          h('button', { className: 'aac-btn', type: 'submit' }, '保存本次决策策略'),
          h('button', { className: 'aac-btn', type: 'button', onClick: () => setMessage('候选智能体启动入口已锁定：不会伪造候选，也不会调用不存在的 judgeRoute。') }, '启动候选智能体'),
          h('p', { className: 'aac-note', role: 'status' }, message || '候选只生成方案文本，不执行候选命令、不修改文件、不部署。')))
    }

    function ArenaCard({ arena }) {
      if (!arena) {
        return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
          h('div', { className: 'aac-card-head' }, h('h2', null, '竞技记录'), h('span', null, '尚未运行')),
          h('div', { className: 'aac-list' },
            h('p', { className: 'aac-note', style: { margin: '2px 8px' } }, '还没有竞技记录。需要至少两个由模型独立产出的候选，并提供裁判模型；没有裁判时不会淘汰，也不会产生胜者。'),
           h('div', { className: 'aac-step' }, h('span', { className: 'aac-idx' }, '1'), h('div', null, h('span', { className: 'aac-step-name' }, '候选方案'), h('span', { className: 'aac-step-sub' }, '等待至少两个独立模型候选；不会使用占位方案')), h('span', { className: 'aac-tag' }, '等待')),
           h('div', { className: 'aac-step' }, h('span', { className: 'aac-idx' }, '2'), h('div', null, h('span', { className: 'aac-step-name' }, '裁判模型'), h('span', { className: 'aac-step-sub' }, '需要 judgeRoute；缺失时只读，不淘汰、不产生胜者')), h('span', { className: 'aac-tag' }, '锁定')),
           h('div', { className: 'aac-step' }, h('span', { className: 'aac-idx' }, '3'), h('div', null, h('span', { className: 'aac-step-name' }, '人工审核'), h('span', { className: 'aac-step-sub' }, '竞技场产生完整候选后，才可按候选版本人工选中、淘汰或恢复')), h('span', { className: 'aac-tag' }, '待场次'))))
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

    // Human judging uses the Host's logged native command channel. It never sends
    // a chat prompt, calls a judge model or treats admission as persistence.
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

    const HUMAN_FIELDS = ['id', 'requestId', 'inputHash', 'parentSessionId', 'sourceCommandId', 'runId', 'runHash', 'contractHash', 'candidateId', 'candidateHash', 'action', 'score', 'reason', 'actor', 'createdAt', 'eligibility', 'executionAuthorized']
    const sameJson = (left, right) => {
      if (left === right) return true
      if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false
      const keys = Object.keys(left).sort(), other = Object.keys(right).sort()
      return keys.length === other.length && keys.every((key, i) => key === other[i] && sameJson(left[key], right[key]))
    }
    const stableJson = value => Array.isArray(value) ? `[${value.map(stableJson).join(',')}]` : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}` : JSON.stringify(value)
    async function digestRequest(value) {
      if (!globalThis.crypto?.subtle || typeof TextEncoder !== 'function') throw new Error('缺少安全哈希能力，无法确认回执')
      const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(stableJson(value)))
      return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
    }
    const JOURNAL_KEY = 'dsh-ai-coach.pending-judgments.v1'
    function pendingMarker(sessionId, request, inputHash) {
      return { schema: 'dsh-ai-agent-coach/marker/v2', sessionId, requestId: request.requestId, runId: request.runId, runHash: request.runHash, inputHash }
    }
    function readJudgmentJournal(storage, sessionId, run) {
      try {
        if (!storage || !coachSessionId(sessionId) || !run?.runId || !/^[a-f0-9]{64}$/.test(run?.integrity?.hash || '')) return { status: 'unavailable' }
        const raw = storage.getItem(JOURNAL_KEY) || '{}'
        if (raw.length > 65536) return { status: 'invalid' }
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { status: 'invalid' }
        const entry = Object.hasOwn(parsed, sessionId) ? parsed[sessionId] : null
        if (!entry) return { status: 'empty' }
        if (entry.schema === 'dsh-ai-agent-coach/marker/v2' && entry.sessionId === sessionId) {
          if (!/^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/.test(entry.requestId || '') || typeof entry.runId !== 'string' || !entry.runId.trim() || !/^[a-f0-9]{64}$/.test(entry.runHash || '') || !/^[a-f0-9]{64}$/.test(entry.inputHash || '')) return { status: 'invalid' }
          if (Object.keys(entry).sort().join(',') !== ['schema','sessionId','requestId','runId','runHash','inputHash'].sort().join(',')) return { status: 'invalid' }
          return { status: 'marker', entry }
        }
        if (entry.schema === 'dsh-ai-agent-coach/expired/v1' && entry.sessionId === sessionId) {
          if (Object.keys(entry).sort().join(',') !== ['schema','sessionId','requestId','runId','runHash','inputHash'].sort().join(',') || !/^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/.test(entry.requestId || '') || typeof entry.runId !== 'string' || !entry.runId.trim() || !/^[a-f0-9]{64}$/.test(entry.runHash || '') || !/^[a-f0-9]{64}$/.test(entry.inputHash || '')) return { status: 'invalid' }
          return { status: 'marker', entry }
        }
        const request = entry.request
        if (entry.schema === 'dsh-ai-agent-coach/pending/v1' && entry.sessionId === sessionId && request && /^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/.test(request.requestId || '') && typeof request.runId === 'string' && request.runId.trim() && /^[a-f0-9]{64}$/.test(request.runHash || '') && /^[a-f0-9]{64}$/.test(entry.inputHash || '')) {
          const marker = pendingMarker(sessionId, request, entry.inputHash)
          storage.setItem(JOURNAL_KEY, JSON.stringify({ ...parsed, [sessionId]: marker }))
          const after = JSON.parse(storage.getItem(JOURNAL_KEY) || '{}')
          return sameJson(after[sessionId], marker) ? { status: 'marker', entry: marker } : { status: 'unavailable' }
        }
        // Invalid or unrecognised legacy records remain locked; never use them to
        // authorize a command or display success. Do not silently delete user data.
        return { status: 'invalid' }
      } catch { return { status: 'unavailable' } }
    }
    function writeJudgmentJournal(storage, sessionId, entry) {
      try {
        if (!storage || !coachSessionId(sessionId) || entry?.sessionId !== sessionId || entry.schema !== 'dsh-ai-agent-coach/marker/v2' || Object.keys(entry).sort().join(',') !== ['schema','sessionId','requestId','runId','runHash','inputHash'].sort().join(',')) return false
        const raw = storage.getItem(JOURNAL_KEY) || '{}'
        if (raw.length > 65536) return false
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.hasOwn(parsed, sessionId) || Object.keys(parsed).length >= 20) return false
        const next = JSON.stringify({ ...parsed, [sessionId]: entry })
        if (next.length > 65536) return false
        storage.setItem(JOURNAL_KEY, next)
        const check = JSON.parse(storage.getItem(JOURNAL_KEY) || '{}')
        return sameJson(check[sessionId], entry)
      } catch { return false }
    }
    function clearJudgmentJournal(storage, sessionId, requestId) {
      try {
        if (!storage) return false
        const parsed = JSON.parse(storage.getItem(JOURNAL_KEY) || '{}')
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || (parsed[sessionId]?.request?.requestId || parsed[sessionId]?.requestId) !== requestId) return false
        delete parsed[sessionId]
        storage.setItem(JOURNAL_KEY, JSON.stringify(parsed))
        const after = JSON.parse(storage.getItem(JOURNAL_KEY) || '{}')
        return Boolean(after && typeof after === 'object' && !Array.isArray(after) && !Object.hasOwn(after, sessionId))
      } catch { return false }
    }
    function verifyJudgmentReceipt(task, sessionId, request, inputHash) {
      if (!task || task.ownerSessionId !== sessionId || !request || !/^[a-f0-9]{64}$/.test(inputHash || '')) return { status: 'unknown', text: '等待本会话投影与输入哈希' }
      if (!Array.isArray(task.judgmentReceipts) || !Array.isArray(task.humanJudgments)) return { status: 'unknown', text: '回执投影尚未加载' }
      const currentRun = (task.runs || []).find(item => item?.runId === request.runId)
      if (!currentRun || currentRun.integrity?.hash !== request.runHash || currentRun.contractHash !== request.contractHash) return { status: 'unknown', text: '场次已改变，不能确认旧请求' }
      const matches = task.judgmentReceipts.filter(item => item?.requestId === request.requestId)
      if (!matches.length) return { status: 'unknown', text: '等待宿主保存回执' }
      if (matches.some(item => item.parentSessionId !== sessionId || item.inputHash !== inputHash || item.schema !== 'dsh-ai-agent-coach/human-receipt/v1' || typeof item.duplicate !== 'boolean' || !item.commandId) || new Set(matches.map(item => item.commandId)).size !== matches.length) return { status: 'unknown', text: '回执重复或身份存在冲突，未确认保存' }
      if (matches.length === 1 && matches[0].status === 'rejected') return { status: 'rejected', text: matches[0].message || '宿主拒绝了请求' }
      if (matches.some(item => item.status !== 'saved' || !item.record)) return { status: 'unknown', text: '回执结论存在冲突，未确认保存' }
      const primaries = matches.filter(item => item.duplicate === false)
      if (primaries.length !== 1 || matches.some(item => typeof item.commandId !== 'string' || !item.commandId.trim() || item.commandId.length > 256)) return { status: 'unknown', text: '缺少唯一原始回执或命令身份无效，未确认保存' }
      const receipt = primaries[0], rec = receipt.record
      if (rec.actor !== 'human-command' || !Number.isFinite(rec.createdAt) || rec.createdAt < 0 || rec.executionAuthorized !== false || rec.sourceCommandId !== receipt.commandId || matches.some(item => !sameJson(item.record, rec))) return { status: 'unknown', text: '回执身份或来源不完整，未确认保存' }
      for (const key of ['requestId', 'runId', 'runHash', 'contractHash', 'candidateId', 'candidateHash', 'action', 'score', 'reason']) if (rec[key] !== request[key]) return { status: 'unknown', text: '回执与请求不一致，未确认保存' }
      if (rec.parentSessionId !== sessionId || rec.inputHash !== inputHash) return { status: 'unknown', text: '回执会话或哈希不一致，未确认保存' }
      const records = task.humanJudgments.filter(item => item?.requestId === request.requestId && item?.parentSessionId === sessionId)
      if (records.length !== 1 || HUMAN_FIELDS.some(key => !Object.hasOwn(rec, key) || !Object.hasOwn(records[0], key) || !sameJson(rec[key], records[0][key]))) return { status: 'unknown', text: '人工记录缺失、重复或不一致，未确认保存' }
      return { status: 'saved', text: '已保存人工评判；未执行候选代码，也不代表独立验收' }
    }
    async function reconcileExpiredJudgment(task, sessionId, marker) {
      if (!task || task.ownerSessionId !== sessionId || marker?.sessionId !== sessionId || !/^[a-f0-9]{64}$/.test(marker.inputHash || '')) return { status: 'unknown', text: '等待本会话持久回执' }
      const records = (Array.isArray(task.humanJudgments) ? task.humanJudgments : []).filter(item => item?.requestId === marker.requestId && item?.parentSessionId === sessionId)
      if (!records.length) {
        const run = (Array.isArray(task.runs) ? task.runs : []).find(item => item?.runId === marker.runId && item?.integrity?.hash === marker.runHash)
        const receipts = (Array.isArray(task.judgmentReceipts) ? task.judgmentReceipts : []).filter(item => item?.requestId === marker.requestId)
        const receipt = receipts[0]
        if (run && receipts.length === 1 && receipt?.schema === 'dsh-ai-agent-coach/human-receipt/v1' && receipt.parentSessionId === sessionId && receipt.inputHash === marker.inputHash && receipt.status === 'rejected' && receipt.record === null && receipt.duplicate === false && typeof receipt.commandId === 'string' && receipt.commandId.trim() && receipt.commandId.length <= 256 && typeof receipt.code === 'string' && receipt.code.trim()) {
          return { status: 'rejected', text: receipt.message || '宿主已拒绝该请求，未保存人工评判' }
        }
        return { status: 'unknown', text: '等待唯一的人工记录或匹配的宿主拒绝回执' }
      }
      if (records.length !== 1) return { status: 'unknown', text: '等待唯一的人工记录' }
      const record = records[0]
      const request = Object.fromEntries(['requestId','runId','runHash','contractHash','candidateId','candidateHash','action','score','reason'].map(key => [key, record[key]]))
      if (request.runId !== marker.runId || request.runHash !== marker.runHash) return { status: 'unknown', text: '场次身份不匹配' }
      try {
        if (await digestRequest(request) !== marker.inputHash) return { status: 'unknown', text: '记录哈希不匹配' }
        return verifyJudgmentReceipt(task, sessionId, request, marker.inputHash)
      } catch { return { status: 'unknown', text: '无法核对请求哈希' } }
    }
    async function sendHumanCommand(sessions, sessionId, request, stillCurrent, timeoutMs = 15000) {
      if (!sessions?.retain || !coachSessionId(sessionId)) throw new Error('当前会话服务不可用')
      let ref, timer, dispatched = false
      const controller = new AbortController()
      let timedOut = false
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => { timedOut = true; controller.abort(); reject(new Error('等待超时，保存状态未知；宿主命令可能仍在执行，暂不能重试')) }, timeoutMs) })
      const alive = () => !timedOut && stillCurrent()
      try {
        ref = sessions.retain(sessionId, { source: 'controllerOperation', signal: controller.signal })
        const binding = await Promise.race([ref.ready, timeout])
        if (!alive()) return { status: 'cancelled', dispatched }
        if (ref.sessionId !== sessionId || binding?.sessionId !== sessionId || binding?.session?.sessionId !== sessionId || typeof binding.session.command !== 'function') throw new Error('会话身份不匹配，未提交')
        dispatched = true
        const result = await Promise.race([binding.session.command(`/coach-judge ${JSON.stringify(request)}`), timeout])
        if (!alive()) return { status: 'cancelled', dispatched }
        if (result?.ok !== true) throw new Error(result?.error?.message || '命令传输失败，保存状态未知')
        if (result.value?.matched !== true) throw new Error('原生命令未匹配或返回值无效，未确认保存')
        return { status: 'awaiting', dispatched }
      } catch (error) {
        const failure = new Error(error?.message || '原生命令调用失败')
        failure.dispatched = dispatched
        throw failure
      } finally {
        clearTimeout(timer)
        try { ref?.release() } catch { /* failure must not change an unknown outcome to success */ }
      }
    }

    function JudgingCard({ run, sessionId, coach, sessions, enabled = false }) {
      const [candidateKey, setCandidateKey] = useState('')
      const [action, setAction] = useState('pick')
      const [score, setScore] = useState('')
      const [reason, setReason] = useState('')
      const [pending, setPending] = useState(null)
      const [marker, setMarker] = useState(null)
      const [markerOutcome, setMarkerOutcome] = useState(null)
      const [message, setMessage] = useState('')
      const [busy, setBusy] = useState(false)
      const [receiptTimedOut, setReceiptTimedOut] = useState(false)
      const [recovery, setRecovery] = useState('checking')
      const [rememberReason, setRememberReason] = useState(false) // consent to a durable, reason-free pending marker only
      const mounted = typeof useRef === 'function' ? useRef(false) : { current: false }
      const epoch = typeof useRef === 'function' ? useRef(0) : { current: 0 }
      const lock = typeof useRef === 'function' ? useRef(false) : { current: false }
      const receiptTimer = typeof useRef === 'function' ? useRef(null) : { current: null }
      const liveIdentity = typeof useRef === 'function' ? useRef(null) : { current: null }
      const identity = JSON.stringify([sessionId, run?.runId, run?.integrity?.hash, run?.contractHash])
      liveIdentity.current = identity
      if (typeof useEffect === 'function') useEffect(() => {
        mounted.current = true; epoch.current += 1
        setPending(null); setMarker(null); setMarkerOutcome(null); setMessage(''); setBusy(false); setReceiptTimedOut(false); lock.current = false
        return () => { mounted.current = false; epoch.current += 1; clearTimeout(receiptTimer.current); receiptTimer.current = null }
      }, [sessionId, run?.runId, run?.integrity?.hash, run?.contractHash])
      const candidates = Array.isArray(run?.history?.at(-1)?.candidates) ? run.history.at(-1).candidates.filter(item => typeof item?.id === 'string' && item.id.trim() && typeof item?.agent === 'string' && /^[a-f0-9]{64}$/.test(item?.versionHash || '')) : []
      const canJudge = Boolean(coachSessionId(sessionId) && run?.runId && /^[a-f0-9]{64}$/.test(run?.integrity?.hash || '') && candidates.length)
      const selected = candidates.find(item => JSON.stringify([item.id, item.versionHash]) === candidateKey)
      const outcome = pending ? verifyJudgmentReceipt(coach, sessionId, pending.request, pending.inputHash) : null
      if (typeof useEffect === 'function') useEffect(() => {
        let active = true
        const token = epoch.current
        const stillCurrent = () => active && mounted.current && epoch.current === token && liveIdentity.current === identity
        setRecovery('checking')
        const existing = readJudgmentJournal(typeof sessionStorage === 'undefined' ? null : sessionStorage, sessionId, run)
        if (existing.status === 'marker' && stillCurrent()) {
          setMarker(existing.entry); setRecovery('marker'); setMessage('发现本标签页未确认请求；等待宿主对账，不会自动重发')
        } else if (stillCurrent()) setRecovery(existing.status)
        return () => { active = false }
      }, [sessionId, run?.runId, run?.integrity?.hash, run?.contractHash])
      if (typeof useEffect === 'function') useEffect(() => {
        if (!marker || pending || !coach) return undefined
        let active = true
        const token = epoch.current
        reconcileExpiredJudgment(coach, sessionId, marker).then(result => {
          if (!active || !mounted.current || epoch.current !== token || liveIdentity.current !== identity) return
          setMarkerOutcome(result)
          if (['saved', 'rejected'].includes(result.status)) {
            if (clearJudgmentJournal(typeof sessionStorage === 'undefined' ? null : sessionStorage, sessionId, marker.requestId)) { setRecovery('empty'); setMarker(null) }
            else { setRecovery('unavailable'); setMessage('回执已到达，但本地标记无法清理；禁止新提交') }
          }
        })
        return () => { active = false }
      }, [marker?.requestId, coach, sessionId, identity, pending])
      if (typeof useEffect === 'function') useEffect(() => {
        if (!pending || outcome?.status !== 'unknown') return undefined
        const timer = setTimeout(() => { if (mounted.current && liveIdentity.current === identity) setReceiptTimedOut(true) }, 15000)
        receiptTimer.current = timer
        return () => { clearTimeout(timer); if (receiptTimer.current === timer) receiptTimer.current = null }
      }, [pending?.request?.requestId, outcome?.status, identity])
      if (typeof useEffect === 'function') useEffect(() => {
        if (!pending || !['saved', 'rejected'].includes(outcome?.status)) return
        if (!clearJudgmentJournal(typeof sessionStorage === 'undefined' ? null : sessionStorage, sessionId, pending.request.requestId)) {
          setRecovery('unavailable'); setMessage('回执已到达，但本地待确认记录无法清理；禁止新提交')
          return
        }
        setRecovery('empty')
      }, [pending?.request?.requestId, outcome?.status, sessionId])
      // Locked until mounted-UI, recovery and independent-review gates pass.
      // Unit tests of helpers do not authorize invoking the native command.
      const nativeJudgingReady = enabled === true && coach?.ownerSessionId === sessionId && typeof sessions?.retain === 'function' && typeof useRef === 'function' && typeof useEffect === 'function' && typeof globalThis.crypto?.randomUUID === 'function' && typeof globalThis.crypto?.subtle?.digest === 'function' && typeof TextEncoder === 'function'
      const save = async (event) => {
        event?.preventDefault?.()
        if (!nativeJudgingReady || lock.current || pending || recovery !== 'empty' || !rememberReason || !canJudge || !selected || candidates.filter(item => item.id === selected.id && item.versionHash === selected.versionHash).length !== 1 || !sessions || !globalThis.crypto?.randomUUID) return
        const number = Number(score)
        if (!score.trim() || !Number.isInteger(number) || number < 0 || number > 100 || !reason.trim() || reason.trim().length > 2000) { setMessage('请输入0–100整数评分和1–2000字理由'); return }
        lock.current = true; setBusy(true); setMarkerOutcome(null); setMarker(null); setReceiptTimedOut(false); setMessage('提交中，等待宿主回执')
        const token = epoch.current
        const stillCurrent = () => mounted.current && epoch.current === token && liveIdentity.current === identity
        let submission = null
        const clearUnsent = () => submission && clearJudgmentJournal(typeof sessionStorage === 'undefined' ? null : sessionStorage, sessionId, submission.requestId)
        try {
          const payload = { requestId: globalThis.crypto.randomUUID(), runId: run.runId, runHash: run.integrity.hash, contractHash: run.contractHash,
            candidateId: selected.id, candidateHash: selected.versionHash, action, score: number, reason: reason.trim() }
          const hash = await digestRequest(payload)
          if (!stillCurrent()) return
          const entry = pendingMarker(sessionId, payload, hash)
          if (!writeJudgmentJournal(typeof sessionStorage === 'undefined' ? null : sessionStorage, sessionId, entry)) throw new Error('无法安全保留未确认请求，未提交命令')
          submission = payload
          if (!stillCurrent()) { clearUnsent(); return }
          setPending({ request: payload, inputHash: hash })
          setRecovery('marker')
          const result = await sendHumanCommand(sessions, sessionId, payload, stillCurrent)
          if (result.status === 'cancelled' && result.dispatched === false) {
            const cleared = clearUnsent()
            if (stillCurrent()) { if (cleared) { setPending(null); setRecovery('empty') } else setRecovery('unavailable'); setMessage('命令尚未发送，已取消') }
          } else if (stillCurrent() && result.status === 'awaiting') setMessage('命令已匹配，等待本会话持久回执；不是已保存')
        } catch (error) {
          if (error?.dispatched === false && clearUnsent() && stillCurrent()) { setPending(null); setRecovery('empty') }
          if (stillCurrent()) setMessage(error?.message || '提交失败，保存状态未知')
        }
        finally { if (stillCurrent()) { lock.current = false; setBusy(false) } }
      }
      // `session.command` does not expose cancellation. Even after a UI timeout
      // or navigation, the already-admitted host command may still commit.
      // Do not allow a second invocation until a durable receipt is observed.

      return h('section', { className: 'aac-card', style: { marginTop: '14px' } },
        h('div', { className: 'aac-card-head' }, h('h2', null, '人工评判'), h('span', null, canJudge ? '本会话原生命令' : '缺少完整场次，仅读')),
        h('div', { className: 'aac-list' }, h('p', { className: 'aac-note' }, '仅记录人工选择，不执行候选代码；保存以当前会话持久回执为准。'),
          canJudge ? h('form', { onSubmit: save },
            h('label', null, '候选版本', h('select', { value: candidateKey, onChange: event => setCandidateKey(event.target.value), required: true }, h('option', { value: '' }, '选择候选'), candidates.map(item => h('option', { key: `${item.id}:${item.versionHash}`, value: JSON.stringify([item.id, item.versionHash]) }, `${item.agent} · ${item.id} · ${item.versionHash.slice(0, 12)}`)))),
            h('label', null, '动作', h('select', { value: action, onChange: event => setAction(event.target.value) }, h('option', { value: 'pick' }, '选中'), h('option', { value: 'retire' }, '淘汰'), h('option', { value: 'restore' }, '恢复'))),
            h('label', null, '评分', h('input', { type: 'number', min: 0, max: 100, step: 1, value: score, onChange: event => setScore(event.target.value), required: true })),
            h('label', null, '理由', h('textarea', { value: reason, maxLength: 2000, onChange: event => setReason(event.target.value), required: true })),
            h('label', null, h('input', { type: 'checkbox', checked: rememberReason, onChange: event => setRememberReason(event.target.checked) }), '允许本标签页保存本次请求的会话/场次标识与输入摘要（SHA-256，非加密），直到宿主回执确认；不保存理由或评分。注意：提交后理由仍会记入宿主会话日志，请勿输入敏感信息'),
            recovery !== 'empty' && !pending ? h('p', { className: 'aac-note' }, `待确认记录不可用或不属于当前场次（${recovery}）；为避免重复评判，禁止新提交。`) : null,
            h('button', { className: 'aac-btn', type: 'submit', disabled: !nativeJudgingReady || busy || !sessions || Boolean(pending) || recovery !== 'empty' || !rememberReason }, nativeJudgingReady ? (busy ? '提交中' : '提交人工评判') : '评判入口暂不可用'),
            pending && outcome?.status === 'unknown' ? h('p', { className: 'aac-note' }, '命令可能仍在宿主执行；未收到持久回执前不能重试或提交新评判。') : null,
            pending && recovery === 'empty' && ['saved', 'rejected'].includes(outcome?.status) ? h('button', { type: 'button', className: 'aac-btn', onClick: () => { setPending(null); setMessage(''); setReceiptTimedOut(false) } }, '开始新评判') : null) : h('p', { className: 'aac-note' }, '没有完整场次及候选版本，历史记录只读。'),
          h('p', { className: 'aac-note', role: 'status' }, outcome?.status === 'saved' || outcome?.status === 'rejected' ? outcome.text : markerOutcome?.status === 'saved' || markerOutcome?.status === 'rejected' ? markerOutcome.text : receiptTimedOut ? '回执等待超时，保存状态未知；命令可能仍在执行，请等待持久回执，不能重试' : message || outcome?.text || '尚未提交'),
          (coach?.humanJudgments || []).filter(item => item.parentSessionId === sessionId && item.runId === run?.runId && item.runHash === run?.integrity?.hash && item.actor === 'human-command' && item.executionAuthorized === false).map(item => h('p', { className: 'aac-note', key: item.id }, `已保存的人工记录 ${item.action} · ${item.candidateId} · ${item.score} 分：${item.reason}；未执行候选`))))
    }

    function LegacyJudgingCard({ arena, decisions, sessions, rankedCandidates }) {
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
        h('p', { className: 'aac-sub' }, `数据来源：本会话投影 · 契约 ${facts.coach?.contract ? `${facts.coach.contract.stages.length} 阶段/${facts.coach.contract.gates.length} Gate` : '无'} · 竞技 ${facts.coach?.arena ? facts.coach.arena.status : '无'} · 抉择 ${Array.isArray(facts.coach?.decisions) ? facts.coach.decisions.length : 0} 条 · 原生人工 ${Array.isArray(facts.coach?.humanJudgments) ? facts.coach.humanJudgments.length : 0} 条`),
        // Clicking the session opens that conversation: the report is a view of the
        // session, so getting back to the conversation must take one click.
        h('p', { className: 'aac-sub' },
          h('button', { className: 'aac-link', type: 'button', title: '回到这个会话的对话', onClick: () => onOpen(row.id) }, `打开对话 · Session ${row.id}`)),
        h('div', { className: 'aac-stats' },
          h('div', { className: 'aac-stat' }, h('small', null, '本轮待办'), h('b', null, facts.progress.state === 'listed' ? `${facts.progress.done} / ${facts.progress.total}` : progressLabel(facts.progress))),
          h('div', { className: 'aac-stat' }, h('small', null, '会话状态'), h('b', null, row.running ? '最近报告：运行中' : row.blank ? '等待输入' : '最近报告：空闲')),
          h('div', { className: 'aac-stat' }, h('small', null, 'Gate记录'), h('b', null, reviewLabel(facts.review)))),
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
        h(ContractCard, { contract: facts.coach?.contract || null, review: facts.review, stageState: facts.coach?.stageState }),
        h(StageReportsCard, { reports: facts.coach?.stageReports }),
        h(RunHistoryCard, { runs: facts.coach?.runs, selected: run?.runId, onSelect: setSelectedRunId }),
        h(ArenaControlCard, { arena: run?.arena || facts.coach?.arena || null, run }),
        h(ArenaCard, { arena: run?.arena || facts.coach?.arena || null }),
        h(ArenaRunCard, { run }),
        h(DecisionsCard, { decisions: run?.decisions || facts.coach?.decisions, agents: run ? [] : facts.coach?.agents, metrics: run?.metrics || facts.coach?.metrics }),
        h(JudgingCard, { key: `${row.id}:${run?.runId || 'none'}`, run, sessionId: row.id, coach: facts.coach, sessions: sessionsBridge, enabled: true }),
        h('div', { className: 'aac-rule' }, '独立验收：未验证。进度与阶段都是 AI 自报；Gate记录只表示结构检查，不证明原始引用真实或审阅独立，仍需要真实证据与独立评审。'),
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

    // View selection is transient navigation state, not a task/binding database.
    // Header navigation carries the exact user Session into the root-scoped panel,
    // including when the panel is kept mounted. All report data remains Host-owned.
    const reportSelection = (() => {
      let selected = null
      const listeners = new Set()
      return {
        getSnapshot: () => selected,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        select: (id) => {
          const next = coachSessionId(id)
          if (selected === next) return
          selected = next
          listeners.forEach(listener => listener())
        },
      }
    })()

    function App({ useSessions, useWorkspaces }) {
      const snapshot = typeof useSessions === 'function' ? useSessions((state) => state) : null
      const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((state) => state) : null
      const selectedId = typeof useSyncExternalStore === 'function'
        ? useSyncExternalStore(reportSelection.subscribe, reportSelection.getSnapshot, reportSelection.getSnapshot)
        : reportSelection.getSnapshot()
      const setSelectedId = reportSelection.select
      const ids = Array.isArray(snapshot?.ids) ? snapshot.ids : []
      const archived = new Set(workspaces?.archivedSessionIds || [])
      const currentId = Object.values(snapshot?.byId || {}).find((row) => (row?.retainedBy?.mainView ?? 0) > 0)?.id
      const rows = workspaces?.phase === 'ready'
        ? ids.map((id) => snapshot.byId?.[id]).filter((row) => row && row.origin !== 'subagent' && !archived.has(row.id) && (!row.blank || row.id === currentId || row.id === selectedId))
        : []
      const ready = snapshot?.phase === 'ready' && workspaces?.phase === 'ready'
      const selected = selectedId ? rows.find((row) => row.id === selectedId) : null
      return h('main', { className: 'aac-root', 'data-aac-revision': CLIENT_REVISION }, h('div', { className: 'aac-shell' },
        h('header', { className: 'aac-top' },
          h('div', null,
            h('div', { className: 'aac-kicker' }, selected ? 'SESSION REPORT' : 'SESSION OVERVIEW', ` · ${CLIENT_REVISION}`),
            h('h1', { className: 'aac-title' }, selected ? '会话整体报告' : 'AI 教练 · 会话总览')),
          // No back control on the overview: a permanently disabled button is noise.
          selected ? h('div', { className: 'aac-acts' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => setSelectedId(null) }, '← 返回大盘')) : null),
        selected ? h(LiveReport, { row: selected, onBack: () => setSelectedId(null), onOpen: (id) => { if (typeof openSessionBridge === 'function') openSessionBridge(id) } }) : h(Overview, { rows, ready, onOpen: setSelectedId })))
    }

    // Entry points: the left sidebar panel (main column) and the Session header
    // button. The header button switches the main column to this panel, which is
    // the one navigation the client service catalog actually exposes.
    function CoachHeaderButton({ sessionId }) {
      return h('button', { className: 'aac-open', type: 'button', title: '在主区打开本会话 AI 教练', onClick: () => {
        if (typeof selectPanel !== 'function' || !coachSessionId(sessionId)) return
        reportSelection.select(sessionId)
        selectPanel(PANEL_ID)
      } }, '✦ AI 教练')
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
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'ai-agent-coach-open', order: -5 }, (props = {}) => h(UserSessionOnly, { sessionId: props.sessionId || props.session?.sessionId, useSessions: props.useSessions }, h(CoachHeaderButton, { sessionId: props.sessionId || props.session?.sessionId }))))
    }
    module.exports = { name, inject, apply }
    // Exposed for the render tests so the guidance rule and the two views are
    // checked directly, without needing a live React state machine.
    if (typeof globalThis === 'object') globalThis.__DSH_COACH_TEST_HOOKS__ = { nextStepOf, sessionFacts, Overview, Report, LiveReport, observeProjectionSources, liveProjectionRow, RunHistoryCard, ArenaRunCard, selectArenaRun, JudgingCard, LegacyJudgingCard, verifyJudgmentReceipt, reconcileExpiredJudgment, sendHumanCommand, digestRequest, pendingMarker, readJudgmentJournal, writeJudgmentJournal, clearJudgmentJournal, DecisionsCard }
    return module.exports
  }
})
