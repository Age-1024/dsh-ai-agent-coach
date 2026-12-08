window.__ModuleLoader__.load({
  id: 'dsh-ai-agent-coach',
  factory: (require) => {
    const module = { exports: {} }
    const React = require('react')
    const { createElement: h, useEffect, useMemo, useState } = React

    const NAME = 'dsh-ai-agent-coach'
    const PANEL_ID = 'ai-agent-coach'
    const STORAGE_KEY = 'dsh-ai-agent-coach.tasks.v1'
    const CATEGORIES = [
      { id: 'all', label: '全部', short: '全部' },
      { id: 'requirements', label: '写需求', short: '需求' },
      { id: 'feature', label: '写功能', short: '功能' },
      { id: 'verification', label: '做验证', short: '验证' },
      { id: 'skill', label: '写技能', short: '技能' },
      { id: 'mcp', label: '使用 MCP', short: 'MCP' },
      { id: 'operations', label: '运维演练', short: '运维' },
      { id: 'deployment', label: '部署上线', short: '部署' },
      { id: 'evolution', label: '进化竞技场', short: '进化' },
    ]
    const MODES = [
      { id: 'coach', label: '教练模式', hint: '每个阶段给提示' },
      { id: 'autopilot', label: '自动模式', hint: '自动执行，最后评审' },
      { id: 'exam', label: '考试模式', hint: '少提示，测独立能力' },
    ]
    const STAGE_MAP = {
      requirements: ['目标澄清', '用户故事与规则', '验收标准', '边界场景', '独立评审'],
      feature: ['仓库探索', '影响范围与计划', '实现功能', '补充测试', 'Diff 与回归评审'],
      verification: ['建立判断标准', '正向验证', '负向与对抗验证', '可重复性检查', '验证报告'],
      skill: ['识别触发条件', '提取前置条件', '编写步骤与禁区', '加入验证与回归', 'Skill 评审'],
      mcp: ['确认工具目的', '理解 Schema 与权限', '预测调用', '执行与解读结果', '工具卡片复盘'],
      operations: ['现状与风险盘点', 'Preflight 检查', '可观测性与故障演练', '恢复或回滚', '事故复盘'],
      deployment: ['发布计划', '预发布验证', '灰度或分批发布', '上线观测', '回滚与复盘'],
      evolution: ['多智能体发散', '强模型综合', '末尾淘汰', '优胜变异', '收敛验收'],
    }
    const GATE_MAP = {
      requirements: ['目标清楚', '验收可测试', '边界已覆盖', '独立评审'],
      feature: ['上下文理解', '范围受控', '行为正确', '回归覆盖'],
      verification: ['判断标准', '正向覆盖', '负向覆盖', '可复现'],
      skill: ['触发条件', '步骤可复用', '安全边界', '回归就绪'],
      mcp: ['工具目的', 'Schema 安全', '调用有据', '结果正确解读'],
      operations: ['Preflight', '可观测', '故障演练', '恢复已证实'],
      deployment: ['发布就绪', '预发布通过', '灰度观测', '回滚已证实'],
      evolution: ['候选独立', '评分有据', '末尾已淘汰', '变异可追溯'],
    }
    const ARTIFACT_MAP = {
      requirements: ['requirements.md', 'user-stories.md', 'acceptance-tests.md'],
      feature: ['implementation-plan.md', 'source-diff.md', 'test-plan.md'],
      verification: ['verification-matrix.md', 'verification-report.md', 'failure-cases.md'],
      skill: ['SKILL.md', 'skill-examples.md', 'skill-regression.md'],
      mcp: ['mcp-tool-card.md', 'call-prediction.md', 'result-interpretation.md'],
      operations: ['preflight-checklist.md', 'observability-plan.md', 'incident-report.md'],
      deployment: ['deployment-plan.md', 'observability-plan.md', 'rollback-plan.md'],
      evolution: ['candidate-outputs.md', 'judge-report.md', 'elimination-history.md', 'mutation-plan.md'],
    }
    const LABELS = Object.fromEntries(CATEGORIES.slice(1).map((item) => [item.id, item.label]))
    const MODE_LABELS = Object.fromEntries(MODES.map((item) => [item.id, item.label]))
    // The current DSH conversation composer is session-scoped. The dock bridge is
    // mounted by the same client bundle and lets the top-level Coach panel send a
    // prompt into whichever conversation is currently open.
    const composerBridge = { current: null, pending: null }
    const sessionBridge = { current: null, listeners: new Set() }
    let layoutBridge = null
    let rightSidebarBridge = null
    let rightSidebarTabsBridge = null
    let rightSidebarTabDispose = null
    const COACH_TAB_ID = 'ai-agent-coach-session'
    const COACH_TAB_KIND = 'ai-agent-coach-session'

    const CSS = `
      .aac-root{--aac-bg:#0e1422;--aac-panel:#151d2e;--aac-panel-2:#1b2538;--aac-border:rgba(173,194,235,.16);--aac-border-strong:rgba(173,194,235,.3);--aac-text:#eef3ff;--aac-muted:#9aa9c4;--aac-faint:#71809b;--aac-brand:#79a9ff;--aac-brand-strong:#568eff;--aac-success:#51d39b;--aac-warning:#f3bf68;--aac-danger:#ff7f86;--aac-shadow:0 14px 44px rgba(0,0,0,.22);height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,var(--aac-bg));color:var(--dsw-alias-label-primary,var(--aac-text));font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;overflow:auto}
      @media (prefers-color-scheme:light){.aac-root{--aac-bg:#f5f7fb;--aac-panel:#fff;--aac-panel-2:#f2f5fb;--aac-border:rgba(35,53,86,.13);--aac-border-strong:rgba(35,53,86,.28);--aac-text:#17233a;--aac-muted:#60708a;--aac-faint:#8490a4;--aac-brand:#356ee8;--aac-brand-strong:#245bd4;--aac-shadow:0 12px 32px rgba(41,61,98,.12)}}
      .aac-root *{box-sizing:border-box}.aac-shell{position:relative;max-width:1240px;margin:0 auto;padding:28px clamp(18px,4vw,56px) 56px}.aac-hero-glow{position:absolute;top:-90px;right:8%;width:420px;height:220px;pointer-events:none;background:radial-gradient(ellipse at center,color-mix(in srgb,var(--aac-brand) 20%,transparent),transparent 68%);filter:blur(6px);opacity:.7}.aac-header,.aac-tabs,.aac-layout{position:relative;z-index:1}.aac-header{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:22px;padding:18px 20px;border:1px solid var(--aac-border);border-radius:16px;background:linear-gradient(135deg,color-mix(in srgb,var(--aac-panel) 88%,transparent),color-mix(in srgb,var(--aac-brand) 7%,var(--aac-panel)));box-shadow:var(--aac-shadow)}.aac-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--aac-brand);font-weight:700}.aac-title{font-size:30px;line-height:1.2;margin:6px 0 8px;font-weight:750;letter-spacing:-.04em}.aac-subtitle{max-width:680px;color:var(--aac-muted);margin:0;font-size:13px}.aac-header-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.aac-btn{appearance:none;border:1px solid var(--aac-border);background:transparent;color:var(--aac-text);border-radius:9px;padding:8px 12px;font:inherit;font-size:12px;cursor:pointer;transition:.16s ease}.aac-btn:hover{border-color:var(--aac-border-strong);background:var(--aac-panel-2)}.aac-btn:focus-visible,.aac-tab:focus-visible,.aac-input:focus-visible,.aac-select:focus-visible,.aac-textarea:focus-visible{outline:2px solid var(--aac-brand);outline-offset:2px}.aac-btn-primary{border-color:transparent;background:var(--aac-brand-strong);color:#fff;font-weight:600}.aac-btn-primary:hover{background:var(--aac-brand)}.aac-btn-danger{color:var(--aac-danger)}.aac-tabs{display:flex;gap:5px;flex-wrap:wrap;padding-bottom:16px;border-bottom:1px solid var(--aac-border);margin-bottom:20px}.aac-tab{border:0;background:transparent;color:var(--aac-muted);border-radius:8px;padding:7px 11px;font:inherit;font-size:12px;cursor:pointer}.aac-tab:hover{background:var(--aac-panel-2);color:var(--aac-text)}.aac-tab[data-active=true]{background:color-mix(in srgb,var(--aac-brand) 16%,transparent);color:var(--aac-text);font-weight:600}.aac-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(320px,.8fr);gap:18px;align-items:start}.aac-card{border:1px solid var(--aac-border);border-radius:16px;background:linear-gradient(145deg,var(--aac-panel),color-mix(in srgb,var(--aac-panel) 88%,var(--aac-brand)));box-shadow:var(--aac-shadow);backdrop-filter:blur(14px)}.aac-card-pad{padding:18px}.aac-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.aac-section-title{font-size:15px;font-weight:650;margin:0}.aac-section-meta{font-size:11px;color:var(--aac-muted)}.aac-task-list{display:flex;flex-direction:column;gap:10px}.aac-task{width:100%;text-align:left;border:1px solid var(--aac-border);border-radius:11px;background:var(--aac-panel-2);color:var(--aac-text);padding:13px;cursor:pointer;transition:.16s ease}.aac-task:hover,.aac-task[data-active=true]{border-color:var(--aac-brand);box-shadow:0 0 0 1px color-mix(in srgb,var(--aac-brand) 30%,transparent)}.aac-task-top{display:flex;align-items:center;gap:10px}.aac-task-title{font-weight:600;min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-pill{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:3px 7px;font-size:10px;line-height:1.2;background:color-mix(in srgb,var(--aac-brand) 14%,transparent);color:var(--aac-brand);white-space:nowrap}.aac-pill[data-kind=success]{background:color-mix(in srgb,var(--aac-success) 14%,transparent);color:var(--aac-success)}.aac-task-summary{display:flex;gap:12px;color:var(--aac-muted);font-size:11px;margin-top:8px}.aac-progress{height:5px;background:color-mix(in srgb,var(--aac-text) 10%,transparent);border-radius:99px;overflow:hidden;margin-top:12px}.aac-progress>span{display:block;height:100%;background:linear-gradient(90deg,var(--aac-brand),var(--aac-success));border-radius:99px}.aac-empty{padding:28px 18px;text-align:center;color:var(--aac-muted);border:1px dashed var(--aac-border-strong);border-radius:11px}.aac-empty strong{display:block;color:var(--aac-text);margin-bottom:6px}.aac-detail{position:sticky;top:18px}.aac-detail-intro{color:var(--aac-muted);margin:0 0 16px}.aac-completion{padding:10px 12px;border:1px solid color-mix(in srgb,var(--aac-warning) 35%,transparent);border-radius:9px;background:color-mix(in srgb,var(--aac-warning) 10%,transparent);color:var(--aac-warning);font-size:11px;margin-bottom:16px}.aac-completion-done{border-color:color-mix(in srgb,var(--aac-success) 35%,transparent);background:color-mix(in srgb,var(--aac-success) 10%,transparent);color:var(--aac-success)}.aac-evidence-form{display:flex;flex-direction:column;gap:8px;margin-top:16px;padding:12px;border:1px solid var(--aac-border);border-radius:10px;background:var(--aac-panel-2)}.aac-session-tab{height:100%;min-height:0;background:var(--aac-bg);color:var(--aac-text);overflow:auto}.aac-session-shell{padding:18px 16px 24px}.aac-session-kicker{font-size:10px;letter-spacing:.14em;color:var(--aac-brand);font-weight:800}.aac-session-title{margin:6px 0 8px;font-size:20px;letter-spacing:-.03em}.aac-session-goal{color:var(--aac-muted);font-size:12px;line-height:1.55;margin:0 0 16px}.aac-session-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:14px}.aac-session-stats>div{border:1px solid var(--aac-border);border-radius:10px;background:var(--aac-panel);padding:9px}.aac-session-stats small{display:block;color:var(--aac-faint);font-size:10px}.aac-session-stats strong{display:block;margin-top:2px;font-size:17px}.aac-session-next{display:flex;align-items:center;justify-content:space-between;gap:9px;border:1px solid color-mix(in srgb,var(--aac-brand) 35%,transparent);border-radius:11px;background:color-mix(in srgb,var(--aac-brand) 9%,var(--aac-panel));padding:10px;font-size:11px;color:var(--aac-text)}.aac-session-next span{min-width:0}.aac-session-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.aac-session-actions .aac-btn{flex:1;min-width:120px}.aac-session-rule{margin-top:16px;padding:10px;border:1px dashed var(--aac-border-strong);border-radius:9px;color:var(--aac-muted);font-size:11px;line-height:1.55}.aac-session-foot{margin-top:16px;color:var(--aac-faint);font-size:10px}.aac-session-badge{display:inline-flex;margin-top:10px;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--aac-brand) 13%,transparent);color:var(--aac-brand);font-size:11px}.aac-session-open{border:0;border-radius:7px;background:linear-gradient(135deg,#79a9ff,#7d68ff);color:#fff;width:28px;height:28px;cursor:pointer;font:inherit;box-shadow:0 3px 12px rgba(86,142,255,.3)}.aac-session-open:hover{filter:brightness(1.12);transform:translateY(-1px)}.aac-evidence-form h3{margin:0;font-size:12px}.aac-evidence-form .aac-btn{align-self:flex-start}.aac-detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}.aac-stat{border:1px solid var(--aac-border);border-radius:10px;padding:10px;background:var(--aac-panel-2)}.aac-stat-label{color:var(--aac-faint);font-size:10px}.aac-stat-value{font-size:18px;font-weight:700;margin-top:2px}.aac-stage-list,.aac-gate-list{display:flex;flex-direction:column;gap:7px;margin:0;padding:0;list-style:none}.aac-stage,.aac-gate{display:flex;align-items:center;gap:9px;padding:8px 9px;border:1px solid var(--aac-border);border-radius:8px;background:var(--aac-panel-2);font-size:12px}.aac-stage-index{width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--aac-brand) 18%,transparent);color:var(--aac-brand);font-size:10px;font-weight:700;flex:none}.aac-stage[data-done=true] .aac-stage-index{background:color-mix(in srgb,var(--aac-success) 18%,transparent);color:var(--aac-success)}.aac-stage-label,.aac-gate-label{flex:1;min-width:0}.aac-status{font-size:10px;color:var(--aac-muted)}.aac-status[data-state=pass]{color:var(--aac-success)}.aac-status[data-state=fail]{color:var(--aac-danger)}.aac-status[data-state=blocked]{color:var(--aac-warning)}.aac-detail-block{margin-top:18px}.aac-detail-block h3{font-size:12px;margin:0 0 9px}.aac-artifacts{display:flex;gap:6px;flex-wrap:wrap}.aac-artifact{font:inherit;font-size:10px;color:var(--aac-muted);border:1px solid var(--aac-border);background:transparent;border-radius:6px;padding:4px 7px}.aac-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:18px}.aac-form{display:flex;flex-direction:column;gap:12px}.aac-field{display:flex;flex-direction:column;gap:6px}.aac-label{font-size:11px;color:var(--aac-muted);font-weight:600}.aac-input,.aac-select,.aac-textarea{width:100%;border:1px solid var(--aac-border);background:var(--aac-panel-2);color:var(--aac-text);border-radius:8px;padding:9px 10px;font:inherit;font-size:12px}.aac-textarea{min-height:88px;resize:vertical}.aac-form-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.aac-mode-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.aac-mode{border:1px solid var(--aac-border);border-radius:8px;background:var(--aac-panel-2);color:var(--aac-muted);padding:8px;text-align:left;cursor:pointer;font:inherit}.aac-mode[data-active=true]{border-color:var(--aac-brand);color:var(--aac-text);background:color-mix(in srgb,var(--aac-brand) 12%,transparent)}.aac-mode strong{display:block;font-size:11px}.aac-mode small{display:block;font-size:10px;margin-top:2px;color:var(--aac-faint)}.aac-form-foot{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:2px}.aac-note{padding:9px 10px;border-radius:8px;background:color-mix(in srgb,var(--aac-warning) 10%,transparent);color:var(--aac-warning);font-size:11px}.aac-json{max-height:160px;overflow:auto;white-space:pre-wrap;font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--aac-muted);border:1px solid var(--aac-border);border-radius:8px;background:var(--aac-bg);padding:10px}.aac-toast{position:fixed;right:20px;bottom:20px;z-index:20;padding:9px 12px;border-radius:9px;background:var(--aac-text);color:var(--aac-bg);font-size:12px;box-shadow:var(--aac-shadow)}
      @media (max-width:860px){.aac-layout{grid-template-columns:1fr}.aac-detail{position:static}.aac-header{flex-direction:column}.aac-header-actions{justify-content:flex-start}}@media (max-width:520px){.aac-shell{padding:20px 14px 38px}.aac-title{font-size:22px}.aac-form-row{grid-template-columns:1fr}.aac-mode-grid{grid-template-columns:1fr}.aac-detail-grid{grid-template-columns:1fr 1fr}}@media (min-width:861px){.aac-layout{grid-template-columns:minmax(0,1.45fr) minmax(520px,.95fr);gap:24px}.aac-detail{position:sticky;top:18px;max-height:calc(100vh - 54px);overflow:auto}.aac-card-pad{padding:22px}.aac-stage-list,.aac-gate-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.aac-detail-block{margin-top:22px}.aac-evidence-form{display:grid;grid-template-columns:1fr 1fr;align-items:end}.aac-evidence-form h3{grid-column:1/-1}.aac-evidence-form .aac-textarea{grid-column:1/-1}.aac-evidence-form .aac-btn{grid-column:1/-1}.aac-session-shell{padding:22px 18px}.aac-session-stats{gap:8px}}
    `

    const safeParse = (value) => {
      try { return JSON.parse(value) } catch { return null }
    }
    const cleanGoal = (value, category = 'feature') => {
      let goal = typeof value === 'string' ? value.trim() : ''
      // Older builds persisted the whole Markdown contract as `goal`, sometimes
      // with literal `\\n` separators. Keep only its heading and strip repeated
      // category prefixes so the prompt never replays a stale contract.
      goal = goal.split(/\\n|\r?\n/)[0].replace(/^#+\s*/, '').trim()
      const label = LABELS[category]
      if (label) {
        while (goal.startsWith(`${label}：`)) goal = goal.slice(label.length + 1).trim()
      }
      return goal || '未命名工程任务'
    }
    const readTasks = () => {
      if (typeof localStorage === 'undefined') return []
      const value = safeParse(localStorage.getItem(STORAGE_KEY) || '')
      if (!Array.isArray(value)) return []
      return value.map((task) => {
        if (!task || typeof task !== 'object') return null
        const category = LABELS[task.category] ? task.category : 'feature'
        if (task.id === 'demo-ai-coach') return demoTask()
        return { ...task, category, goal: cleanGoal(task.goal, category) }
      }).filter(Boolean)
    }
    const writeTasks = (tasks) => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)) } catch { /* storage is optional */ }
    }
    const demoTask = () => ({
      id: 'demo-ai-coach',
      goal: '为 DSH 插件增加 AI 教 AI 的任务教练',
      category: 'evolution',
      mode: 'coach',
      createdAt: new Date().toISOString(),
      stages: STAGE_MAP.evolution.map((title, index) => ({ title, status: index === 0 ? 'ready' : 'pending' })),
      gates: GATE_MAP.evolution.map((title) => ({ title, status: 'pending', evidence: null })),
      acceptance: ['支持七类 AI 工程教学任务', '任务有阶段、Gate 和证据记录', '成功经验可导出为 Skill'],
      allowedPaths: ['plugins/ai-agent-coach/**'],
      artifacts: ARTIFACT_MAP.evolution,
      contract: '这是一个演示任务：请按阶段推进，提交每个 Gate 的真实证据后才能完成。',
    })
    const createTask = ({ goal, category, mode, acceptance, allowedPaths }) => ({
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      goal: goal.trim(), category, mode, createdAt: new Date().toISOString(),
      stages: STAGE_MAP[category].map((title, index) => ({ title, status: index === 0 ? 'ready' : 'pending' })),
      gates: GATE_MAP[category].map((title) => ({ title, status: 'pending', evidence: null })),
      acceptance: acceptance.split('\n').map((line) => line.trim()).filter(Boolean),
      allowedPaths: allowedPaths.split('\n').map((line) => line.trim()).filter(Boolean),
      artifacts: ARTIFACT_MAP[category],
      contract: '',
    })
    const progressOf = (task) => {
      const done = (task?.stages || []).filter((item) => item.status === 'done').length
      return task?.stages?.length ? Math.round((done / task.stages.length) * 100) : 0
    }
    const scoreOf = (task) => {
      const passed = (task?.gates || []).filter((item) => item.status === 'pass' && item.evidence?.ref && item.evidence?.note).length
      return task?.gates?.length ? Math.round((passed / task.gates.length) * 100) : 0
    }
    const nextStageIndex = (task) => (task?.stages || []).findIndex((stage) => stage.status !== 'done')
    const taskComplete = (task) => Boolean(task?.stages?.length) && task.stages.every((stage) => stage.status === 'done') && scoreOf(task) === 100
    const copyText = async (value) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        return true
      }
      return false
    }
    const contractMarkdown = (task) => {
      const stages = (task.stages || []).map((item, index) => `${index + 1}. ${item.title}`).join('\n')
      const gates = (task.gates || []).map((item) => `- [${item.status === 'pass' && item.evidence?.ref ? 'x' : ' '}] ${item.id ? `${item.id}：` : ''}${item.title}`).join('\n')
      return `# ${LABELS[task.category]}：${task.goal}\n\n- 模式：${MODE_LABELS[task.mode]}\n- 范围：${task.allowedPaths?.join('、') || '待声明'}\n\n## 阶段\n${stages}\n\n## Gate\n${gates}\n\n## 验收标准\n${(task.acceptance || []).map((item) => `- [ ] ${item}`).join('\n') || '- [ ] 由任务启动前补充'}\n\n## 交付物\n${(task.artifacts || []).map((item) => `- ${item}`).join('\n')}`
    }
    const promptPack = (task) => {
      const stages = (task.stages || []).map((stage, index) => `${index + 1}. ${stage.title}（${stage.status === 'done' ? '已完成' : stage.status === 'ready' ? '进行中' : '待开始'}）`).join('\n')
      const gates = (task.gates || []).map((gate) => `- ${gate.id || gate.title}：${gate.title}（${gate.status === 'pass' && gate.evidence?.ref ? '已通过且有证据' : '未通过/待证据'}）`).join('\n')
      const acceptance = (task.acceptance || []).map((item) => `- ${item}`).join('\n')
      const contract = contractMarkdown(task)
      return {
        coach: `你是 AI 工程教练。目标：${task.goal}\n\n阶段：\n${stages}\n\nGate：\n${gates}\n\n验收：\n${acceptance}\n\n重要：以上状态是当前真实任务状态，禁止把待开始或待证据项说成已完成。每次只推进一个阶段；不接受“已完成”口头声明；要求真实证据引用。现在让学员先复述目标、列出未决问题和第一阶段计划。`,
        learner: `你是学员 AI。请按以下契约逐阶段执行：\n${contract}\n\n这是当前任务的唯一状态来源；不要复制或篡改其中的标题、阶段、Gate。每个 Gate 必须提交 gateId、status、note、evidenceRef；没有证据就返回 blocked，不要伪造 pass。先只处理第一个“进行中/待开始”阶段。`,
        reviewer: `你是独立评审 AI。只核对原始证据，不相信学员自报。契约：\n${contract}\n\n检查每个 Gate 的精确 gateId、证据引用、范围、负向场景和回滚证据，并输出 invalid/pass/fail/blocked；不要自行把待验收 Gate 改成 pass。`,
        arena: `让至少两个 AI 独立解决目标：${task.goal}。由更强裁判按正确性、完整性、证据、安全、清晰度排名，末尾淘汰并让胜者变异。每轮保留排名和证据。`,
      }
    }
    const skillMarkdown = (task) => `---\nname: ${task.category}-task-coach\ndescription: 由 AI 工程教练沉淀的可复用任务流程。\n---\n\n# ${task.goal}\n\n## 适用场景\n当需要完成“${LABELS[task.category]}”类任务时使用。\n\n## 操作步骤\n${(task.stages || []).map((item, index) => `${index + 1}. ${item.title}`).join('\n')}\n\n## 必须验收\n${(task.gates || []).map((item) => `- ${item.title}`).join('\n')}\n\n## 安全边界\n- 不把自报完成当成验收证据。\n- 涉及生产操作时先 dry-run、预发布和回滚演练。\n`

    function Icon({ children }) { return h('span', { className: 'aac-icon', 'aria-hidden': 'true' }, children) }
    function TaskCard({ task, active, onClick }) {
      const progress = progressOf(task)
      const score = scoreOf(task)
      return h('button', { className: 'aac-task', 'data-active': active, onClick, type: 'button', 'aria-label': `查看任务：${task.goal}` },
        h('div', { className: 'aac-task-top' }, h('span', { className: 'aac-task-title' }, task.goal), h('span', { className: 'aac-pill' }, LABELS[task.category])),
        h('div', { className: 'aac-task-summary' }, h('span', null, MODE_LABELS[task.mode]), h('span', null, `阶段 ${progress}%`), h('span', null, `Gate ${score}%`)),
        h('div', { className: 'aac-progress', 'aria-label': `阶段完成度 ${progress}%` }, h('span', { style: { width: `${progress}%` } }))
      )
    }
    function Detail({ task, onCopy, onReset, onUpdate, onSend }) {
      const [evidenceGate, setEvidenceGate] = useState('')
      const [evidenceRef, setEvidenceRef] = useState('')
      const [evidenceNote, setEvidenceNote] = useState('')
      if (!task) return h('div', { className: 'aac-card aac-card-pad aac-empty' }, h('strong', null, '选择一个任务开始'), '创建任务后，这里会显示教学契约、Gate 和可复用 Skill。')
      const score = scoreOf(task)
      const stageProgress = progressOf(task)
      const complete = taskComplete(task)
      const currentStage = nextStageIndex(task)
      const submitEvidence = (event) => {
        event.preventDefault()
        if (!evidenceGate || !evidenceRef.trim() || !evidenceNote.trim()) return
        onUpdate({ type: 'evidence', gateIndex: Number(evidenceGate), evidence: { ref: evidenceRef.trim(), note: evidenceNote.trim() } })
        setEvidenceRef('')
        setEvidenceNote('')
      }
      const advanceStage = () => { if (currentStage >= 0) onUpdate({ type: 'stage', stageIndex: currentStage }) }

      return h('div', { className: 'aac-card aac-card-pad aac-detail' },
        h('div', { className: 'aac-section-head' }, h('h2', { className: 'aac-section-title' }, '任务契约'), h('span', { className: 'aac-pill', 'data-kind': score === 100 ? 'success' : undefined }, `${score}% Gate`)),
        h('p', { className: 'aac-detail-intro' }, task.goal),
        h('div', { className: complete ? 'aac-completion aac-completion-done' : 'aac-completion' }, complete ? '✓ 任务已完成：所有阶段完成且所有 Gate 有证据' : `未完成：${currentStage >= 0 ? `请完成「${task.stages[currentStage].title}」` : '仍需补齐 Gate 证据'}；当前 Gate ${score}%`),
        h('div', { className: 'aac-detail-grid' }, h('div', { className: 'aac-stat' }, h('div', { className: 'aac-stat-label' }, '任务类型'), h('div', { className: 'aac-stat-value' }, LABELS[task.category])), h('div', { className: 'aac-stat' }, h('div', { className: 'aac-stat-label' }, '执行模式'), h('div', { className: 'aac-stat-value' }, MODE_LABELS[task.mode])), h('div', { className: 'aac-stat' }, h('div', { className: 'aac-stat-label' }, '阶段进度'), h('div', { className: 'aac-stat-value' }, `${stageProgress}%`)), h('div', { className: 'aac-stat' }, h('div', { className: 'aac-stat-label' }, '独立验收'), h('div', { className: 'aac-stat-value' }, `${score}%`))),
        h('div', { className: 'aac-detail-block' }, h('h3', null, '教学阶段'), h('ul', { className: 'aac-stage-list' }, task.stages.map((stage, index) => h('li', { className: 'aac-stage', 'data-done': stage.status === 'done', key: `${task.id}-stage-${index}` }, h('span', { className: 'aac-stage-index' }, index + 1), h('span', { className: 'aac-stage-label' }, stage.title), h('span', { className: 'aac-status', 'data-state': stage.status }, stage.status === 'done' ? '已完成' : stage.status === 'ready' ? '进行中' : '待开始'))))),
        h('div', { className: 'aac-detail-block' }, h('h3', null, '独立 Gate'), h('ul', { className: 'aac-gate-list' }, task.gates.map((gate, index) => h('li', { className: 'aac-gate', key: `${task.id}-gate-${index}` }, h('span', { className: 'aac-stage-index' }, gate.status === 'pass' ? '✓' : index + 1), h('span', { className: 'aac-gate-label' }, gate.title), h('span', { className: 'aac-status', 'data-state': gate.status }, gate.status === 'pass' ? '通过' : gate.status === 'fail' ? '失败' : '待验收'))))),
        h('div', { className: 'aac-detail-block' }, h('h3', null, '建议交付物'), h('div', { className: 'aac-artifacts' }, task.artifacts.map((artifact) => h('span', { className: 'aac-artifact', key: artifact }, artifact)))),
        h('div', { className: 'aac-detail-block' }, h('h3', null, '推进任务'), h('div', { className: 'aac-actions' }, h('button', { className: 'aac-btn aac-btn-primary', type: 'button', disabled: currentStage < 0, onClick: advanceStage }, currentStage < 0 ? '阶段已全部完成' : `完成当前阶段：${task.stages[currentStage].title}`))),
        h('form', { className: 'aac-evidence-form', onSubmit: submitEvidence }, h('h3', null, '提交 Gate 证据'), h('select', { className: 'aac-select', value: evidenceGate, onChange: (event) => setEvidenceGate(event.target.value) }, h('option', { value: '' }, '选择待验收 Gate'), task.gates.map((gate, index) => h('option', { value: index, key: `${task.id}-evidence-${index}`, disabled: gate.status === 'pass' }, `${gate.title}${gate.status === 'pass' ? '（已提交）' : ''}`))), h('input', { className: 'aac-input', value: evidenceRef, onChange: (event) => setEvidenceRef(event.target.value), placeholder: '证据引用，例如 test://run/123 或 review://diff/abc' }), h('textarea', { className: 'aac-textarea', value: evidenceNote, onChange: (event) => setEvidenceNote(event.target.value), placeholder: '说明评审者实际核对了什么' }), h('button', { className: 'aac-btn aac-btn-primary', type: 'submit' }, '提交证据并通过 Gate')),
        h('div', { className: 'aac-detail-block' }, h('h3', null, '马上开始'), h('div', { className: 'aac-actions' }, h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => onSend(promptPack(task).learner, '学员提示') }, '发送学员提示'), h('button', { className: 'aac-btn', type: 'button', onClick: () => onSend(promptPack(task).coach, '教练提示') }, '发送教练提示'), h('button', { className: 'aac-btn', type: 'button', onClick: () => onSend(promptPack(task).reviewer, '评审提示') }, '发送评审提示'), h('button', { className: 'aac-btn', type: 'button', onClick: () => onSend(promptPack(task).arena, '竞技场提示') }, '发送竞技场提示'))),
        h('div', { className: 'aac-actions' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => onCopy(contractMarkdown(task)) }, h(Icon, null, '↗'), '复制任务契约'), h('button', { className: 'aac-btn', type: 'button', onClick: () => onCopy(skillMarkdown(task)) }, '复制 Skill'), h('button', { className: 'aac-btn aac-btn-danger', type: 'button', onClick: onReset }, '清理演示任务'))
      )
    }
    function NewTaskForm({ onCreated, onCancel }) {
      const [goal, setGoal] = useState('')
      const [category, setCategory] = useState('feature')
      const [mode, setMode] = useState('coach')
      const [acceptance, setAcceptance] = useState('目标行为可被独立验证\n关键失败场景有对应证据')
      const [allowedPaths, setAllowedPaths] = useState('')
      const submit = (event) => {
        event.preventDefault()
        if (!goal.trim()) return
        onCreated(createTask({ goal, category, mode, acceptance, allowedPaths }))
      }
      return h('div', { className: 'aac-card aac-card-pad' },
        h('div', { className: 'aac-section-head' },
          h('h2', { className: 'aac-section-title' }, '新建教学任务'),
          h('span', { className: 'aac-section-meta' }, '先定义契约，再让 AI 执行')
        ),
        h('form', { className: 'aac-form', onSubmit: submit },
          h('label', { className: 'aac-field' },
            h('span', { className: 'aac-label' }, '目标'),
            h('textarea', { className: 'aac-textarea', value: goal, onChange: (event) => setGoal(event.target.value), placeholder: '例如：给现有 Node 服务增加带鉴权的 /reports API', required: true })
          ),
          h('div', { className: 'aac-form-row' },
            h('label', { className: 'aac-field' },
              h('span', { className: 'aac-label' }, '教学类别'),
              h('select', { className: 'aac-select', value: category, onChange: (event) => setCategory(event.target.value) }, CATEGORIES.slice(1).map((item) => h('option', { value: item.id, key: item.id }, item.label)))
            ),
            h('div', { className: 'aac-field' },
              h('span', { className: 'aac-label' }, '执行模式'),
              h('div', { className: 'aac-mode-grid' }, MODES.map((item) => h('button', { className: 'aac-mode', 'data-active': mode === item.id, type: 'button', onClick: () => setMode(item.id), key: item.id }, h('strong', null, item.label), h('small', null, item.hint))))
            )
          ),
          h('label', { className: 'aac-field' },
            h('span', { className: 'aac-label' }, '验收标准（每行一条）'),
            h('textarea', { className: 'aac-textarea', value: acceptance, onChange: (event) => setAcceptance(event.target.value) })
          ),
          h('label', { className: 'aac-field' },
            h('span', { className: 'aac-label' }, '允许路径（每行一条，可选）'),
            h('textarea', { className: 'aac-textarea', value: allowedPaths, onChange: (event) => setAllowedPaths(event.target.value), placeholder: '例如：src/routes/**\ntests/**' })
          ),
          h('div', { className: 'aac-note' }, '安全提醒：本插件只生成任务契约和验收记录，不会替你修改文件、执行命令或部署。'),
          h('div', { className: 'aac-form-foot' },
            h('button', { className: 'aac-btn', type: 'button', onClick: onCancel }, '取消'),
            h('button', { className: 'aac-btn aac-btn-primary', type: 'submit' }, '创建任务')
          )
        )
      )
    }
    function applyTaskUpdate(tasks, taskId, update) {
      return tasks.map((task) => {
        if (task.id !== taskId) return task
        if (update.type === 'stage') {
          const stages = task.stages.map((stage, index) => index === update.stageIndex ? { ...stage, status: 'done' } : stage)
          const next = stages.findIndex((stage) => stage.status !== 'done')
          if (next >= 0) stages[next] = { ...stages[next], status: 'ready' }
          return { ...task, stages }
        }
        if (update.type === 'evidence') {
          const gates = task.gates.map((gate, index) => index === update.gateIndex ? { ...gate, status: 'pass', evidence: update.evidence } : gate)
          return { ...task, gates }
        }
        return task
      })
    }
    function CoachComposerDock({ input, inputActions }) {
      useEffect(() => {
        composerBridge.current = inputActions
        if (composerBridge.pending && inputActions?.submit) {
          const pending = composerBridge.pending
          composerBridge.pending = null
          if (typeof inputActions.setDraft === 'function') inputActions.setDraft(pending)
          else if (typeof inputActions.insertText === 'function') inputActions.insertText(pending, typeof inputActions.captureInsertion === 'function' ? inputActions.captureInsertion() : undefined)
          inputActions.submit()
        }
        return () => { if (composerBridge.current === inputActions) composerBridge.current = null }
      }, [inputActions])
      return null
    }
    function sendToCurrentConversation(prompt) {
      const actions = composerBridge.current
      if (!actions || typeof actions.submit !== 'function') {
        composerBridge.pending = prompt
        layoutBridge?.selectPanel?.('conversation')
        return false
      }
      try {
        if (typeof actions.setDraft === 'function') actions.setDraft(prompt)
        else if (typeof actions.insertText === 'function') actions.insertText(prompt, typeof actions.captureInsertion === 'function' ? actions.captureInsertion() : undefined)
        else { composerBridge.pending = prompt; layoutBridge?.selectPanel?.('conversation'); return false }
        actions.submit()
        return true
      } catch {
        composerBridge.pending = prompt
        layoutBridge?.selectPanel?.('conversation')
        return false
      }
    }
    function App() {
      const [sessionId, setSessionId] = useState(sessionBridge.current)
      useEffect(() => { const listener = () => setSessionId(sessionBridge.current); sessionBridge.listeners.add(listener); return () => sessionBridge.listeners.delete(listener) }, [])
      const [tasks, setTasks] = useState(() => { const stored = readTasks(); return stored.length ? stored : [demoTask()] })
      const [filter, setFilter] = useState('all')
      const [selectedId, setSelectedId] = useState(() => readTasks()[0]?.id || 'demo-ai-coach')
      const [creating, setCreating] = useState(false)
      const [toast, setToast] = useState('')
      useEffect(() => { if (readTasks().length) writeTasks(tasks) }, [tasks])
      useEffect(() => { if (!selectedId || !tasks.some((task) => task.id === selectedId)) setSelectedId(tasks[0]?.id) }, [tasks, selectedId])
      const visible = useMemo(() => filter === 'all' ? tasks : tasks.filter((task) => task.category === filter), [tasks, filter])
      const selected = tasks.find((task) => task.id === selectedId) || visible[0]
      const activeLabel = sessionId ? `当前对话：${sessionId}` : '当前未绑定对话'
      const notify = (message) => { setToast(message); setTimeout(() => setToast(''), 1900) }
      const addTask = (task) => { const next = [task, ...tasks.filter((item) => item.id !== 'demo-ai-coach')]; setTasks(next); writeTasks(next); setSelectedId(task.id); setCreating(false); notify('教学任务已创建') }
      const resetDemo = () => {
        const demo = tasks.find((task) => task.id === 'demo-ai-coach')
        if (!demo) { notify('当前没有演示任务'); return }
        if (tasks.some((task) => task.id !== 'demo-ai-coach')) { notify('已保留真实任务；如需清理请在浏览器存储中单独处理'); setTasks(tasks.filter((task) => task.id !== 'demo-ai-coach')); setSelectedId(tasks.find((task) => task.id !== 'demo-ai-coach')?.id); return }
        setTasks([demoTask()]); setSelectedId('demo-ai-coach'); writeTasks([demoTask()]); notify('已重置演示任务')
      }
      const updateTask = (update) => { const next = applyTaskUpdate(tasks, selected?.id, update); setTasks(next); writeTasks(next); notify(update.type === 'stage' ? '阶段已推进' : 'Gate 证据已记录') }
      const header = h('header', { className: 'aac-header' },
        h('div', null,
          h('div', { className: 'aac-kicker' }, 'AI ENGINEERING COACH'),
          h('h1', { className: 'aac-title' }, 'AI 教 AI 工程教练'),
          h('p', { className: 'aac-subtitle' }, '把需求、功能、验证、技能、MCP、运维和部署上线，变成有阶段、有证据、能复盘的工程教学任务。'), h('span', { className: 'aac-session-badge' }, activeLabel)
        ),
        h('div', { className: 'aac-header-actions' },
          h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => setCreating(true) }, '+ 新建教学任务'),
          h('button', { className: 'aac-btn', type: 'button', onClick: () => rightSidebarBridge?.openTab?.(COACH_TAB_KIND) }, '在对话旁打开'),
          h('button', { className: 'aac-btn', type: 'button', onClick: resetDemo }, '重置演示')
        )
      )
      const tabs = h('nav', { className: 'aac-tabs', 'aria-label': '教学类别' }, CATEGORIES.map((item) => h('button', { className: 'aac-tab', 'data-active': filter === item.id, type: 'button', onClick: () => setFilter(item.id), key: item.id }, item.label)))
      const content = creating
        ? h(NewTaskForm, { onCreated: addTask, onCancel: () => setCreating(false) })
        : h('div', { className: 'aac-layout' },
            h('section', { className: 'aac-card aac-card-pad', 'aria-label': '任务列表' },
              h('div', { className: 'aac-section-head' }, h('h2', { className: 'aac-section-title' }, '我的教学任务'), h('span', { className: 'aac-section-meta' }, `${visible.length} 个任务`)),
              visible.length
                ? h('div', { className: 'aac-task-list' }, visible.map((task) => h(TaskCard, { task, active: selected?.id === task.id, onClick: () => setSelectedId(task.id), key: task.id })))
                : h('div', { className: 'aac-empty' }, h('strong', null, '这个类别还没有任务'), '点击右上角创建一个教学任务。')
            ),
            h('section', { 'aria-label': '任务详情' }, h(Detail, { task: selected, onCopy: async (value) => notify((await copyText(value)) ? '已复制到剪贴板' : '当前环境不支持剪贴板'), onSend: (value, label) => notify(sendToCurrentConversation(value) ? `${label}已发送到当前对话` : '当前没有可用的对话输入框：已复制提示，请打开一个会话后重试'), onReset: resetDemo, onUpdate: updateTask }))
          )
      return h('div', { className: 'aac-root' },
        h('div', { className: 'aac-shell' },
          h('div', { className: 'aac-hero-glow', 'aria-hidden': 'true' }),
          header,
          tabs,
          content
        ),
        toast ? h('div', { className: 'aac-toast', role: 'status' }, toast) : null
      )
    }
    function SessionDock(props) {
      return h(CoachComposerDock, { input: props.input, inputActions: props.inputActions })
    }
    let cssInjected = false
    function injectCss() {
      if (cssInjected || typeof document === 'undefined') return
      const style = document.createElement('style')
      style.setAttribute('data-dsh-ai-agent-coach', '')
      style.textContent = CSS
      document.head.appendChild(style)
      cssInjected = true
    }
    const name = NAME
    const inject = ['slots']
    function SessionCoachTab({ sessionId }) {
      const [tasks] = useState(() => readTasks())
      useEffect(() => { sessionBridge.current = sessionId || 'current'; sessionBridge.listeners.forEach((listener) => listener()); return () => { if (sessionBridge.current === sessionId) sessionBridge.current = null } }, [sessionId])
      const selected = tasks.find((task) => task.id !== 'demo-ai-coach') || tasks[0] || demoTask()
      const progress = progressOf(selected)
      const score = scoreOf(selected)
      const next = nextStageIndex(selected)
      const send = (prompt, label) => { const ok = sendToCurrentConversation(prompt); return h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => sendToCurrentConversation(prompt) }, ok ? `发送${label}` : `发送${label}`) }
      return h('div', { className: 'aac-root aac-session-tab' }, h('div', { className: 'aac-session-shell' }, h('div', { className: 'aac-session-kicker' }, 'AI COACH · CURRENT SESSION'), h('h2', { className: 'aac-session-title' }, '当前对话教练'), h('p', { className: 'aac-session-goal' }, selected.goal), h('div', { className: 'aac-session-stats' }, h('div', null, h('small', null, '整体进度'), h('strong', null, `${progress}%`)), h('div', null, h('small', null, 'Gate'), h('strong', null, `${score}%`)), h('div', null, h('small', null, '下一步'), h('strong', null, next >= 0 ? selected.stages[next].title : '待复盘'))), h('div', { className: 'aac-session-next' }, h('span', null, next >= 0 ? `现在应该做：${selected.stages[next].title}` : '当前任务已完成或等待新任务'), h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).learner) }, '让 AI 执行下一步')), h('div', { className: 'aac-session-actions' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).reviewer) }, '请求独立评审'), h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).arena) }, '启动进化竞技场')), h('div', { className: 'aac-session-rule' }, '规则：不接受自报完成；每个 Gate 必须绑定证据；低分候选只在竞技场中淘汰。'), h('div', { className: 'aac-session-foot' }, `Session ${sessionId || 'current'} · AI Coach 自动随对话加载`)))
    }
    function CoachGuideIcon() {
      return h('span', { style: { display: 'inline-flex', width: '18px', height: '18px', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', background: 'linear-gradient(135deg,#79a9ff,#7d68ff)', color: '#fff', fontSize: '12px', fontWeight: 800 } }, '✦')
    }
    function apply(ctx) {
      layoutBridge = ctx?.get?.('layout') || null
      rightSidebarBridge = ctx?.get?.('sidebarRight') || null
      rightSidebarTabsBridge = ctx?.get?.('sidebarRightTabs') || null
      if (rightSidebarTabsBridge?.register) rightSidebarTabDispose = rightSidebarTabsBridge.register({
        id: COACH_TAB_ID,
        kind: COACH_TAB_KIND,
        priority: 'extension',
        title: () => 'AI 教练',
        keepMounted: true,
        guide: [{ id: 'open', order: 15, title: () => 'AI 教练', description: () => '查看当前对话的任务进度、下一步和独立评审', icon: CoachGuideIcon }],
      })
      injectCss()
      if (!ctx?.slots?.inject || !ctx?.slots?.register) return
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, () => h(App, {})))
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: COACH_TAB_KIND }, (props = {}) => h(SessionCoachTab, props)))
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'ai-agent-coach-open', order: -5 }, ({ sessionId } = {}) => h('button', { className: 'aac-session-open', type: 'button', title: '打开 AI 教练', onClick: () => rightSidebarBridge?.openTab?.(COACH_TAB_KIND) }, '✦')))
      ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: COACH_TAB_KIND }, () => h('span', null, 'AI 教练')))
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({ name: 'conversation.input.dock', id: 'ai-agent-coach-composer-bridge', order: 90, label: 'AI 教练' }, (props = {}) => h(SessionDock, props)))
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 12, label: 'AI 教练' }, (owner = {}) => h('span', { className: 'aac-panel-mark', 'aria-hidden': 'true', style: { display: 'inline-flex', width: `${owner.size || 18}px`, height: `${owner.size || 18}px`, alignItems: 'center', justifyContent: 'center', borderRadius: '6px', background: 'linear-gradient(135deg,#79a9ff,#7d68ff)', color: '#fff', fontSize: `${Math.max(11, Math.round((owner.size || 18) * .65))}px`, fontWeight: 800, boxShadow: '0 3px 12px rgba(86,142,255,.34)' } }, '✦')))
    }
    module.exports = { name, inject, apply }
    return module.exports
  }
})
