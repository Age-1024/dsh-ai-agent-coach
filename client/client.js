window.__ModuleLoader__.load({
  id: 'dsh-ai-agent-coach',
  factory: (require) => {
    const module = { exports: {} }
    const React = require('react')
    const { createElement: h, useEffect, useMemo, useState } = React

    const NAME = 'dsh-ai-agent-coach'
    const PANEL_ID = 'ai-agent-coach'
    const STORAGE_KEY = 'dsh-ai-agent-coach.tasks.v1'
    const AUTONOMY_STORAGE_KEY = 'dsh-ai-agent-coach.autonomy.v1'
    const AUTONOMY_CATEGORIES = ['requirements', 'feature', 'verification', 'skill', 'mcp', 'operations', 'deployment']
    const AUTONOMY_LABELS = { requirements: '需求', feature: '功能', verification: '验证', skill: '技能', mcp: 'MCP', operations: '运维', deployment: '部署' }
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
    const composerBridge = { current: null, pending: null }
    const sessionBridge = { current: null, listeners: new Set() }
    let layoutBridge = null
    let rightSidebarBridge = null
    let rightSidebarTabsBridge = null
    let openRightbar = null
    let currentSessionId = null
    let pluginContext = null
    let rightSidebarTabDispose = null
    const COACH_TAB_ID = 'ai-agent-coach-session'
    const COACH_TAB_KIND = 'ai-agent-coach-session'

    const CSS = `
      .aac-root{--aac-bg:#0b0f14;--aac-surface:#11161d;--aac-surface-2:#171d26;--aac-surface-3:#1d2530;--aac-border:#29323e;--aac-border-strong:#3a4655;--aac-text:#edf1f7;--aac-muted:#9aa5b4;--aac-faint:#6e7a89;--aac-brand:#8ab4ff;--aac-brand-strong:#4f8cff;--aac-success:#4dcc91;--aac-warning:#e7ad55;--aac-danger:#ef717b;--aac-shadow:0 10px 30px rgba(0,0,0,.18);height:100%;min-height:0;background:var(--dsw-alias-bg-layer-1,var(--aac-bg));color:var(--dsw-alias-label-primary,var(--aac-text));font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;overflow:auto}
      @media(prefers-color-scheme:light){.aac-root{--aac-bg:#f6f7f9;--aac-surface:#fff;--aac-surface-2:#f1f3f6;--aac-surface-3:#e9edf2;--aac-border:#dce1e8;--aac-border-strong:#c5ceda;--aac-text:#202631;--aac-muted:#667181;--aac-faint:#8792a1;--aac-brand:#356ee8;--aac-brand-strong:#245bd4;--aac-shadow:0 8px 24px rgba(31,43,62,.09)}}
      .aac-root *{box-sizing:border-box}.aac-root button,.aac-root input,.aac-root textarea,.aac-root select{font:inherit}.aac-shell{max-width:1480px;margin:0 auto;padding:18px 24px 36px}.aac-topbar{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:0 0 16px;border-bottom:1px solid var(--aac-border)}.aac-brand{display:flex;align-items:center;gap:11px;min-width:0}.aac-brand-mark{display:grid;place-items:center;width:30px;height:30px;border:1px solid var(--aac-brand);border-radius:7px;color:var(--aac-brand);font-weight:800;font-size:14px}.aac-brand-copy{min-width:0}.aac-overline{color:var(--aac-brand);font-size:10px;letter-spacing:.16em;font-weight:750}.aac-title{margin:2px 0 0;font-size:19px;line-height:1.2;letter-spacing:-.02em;font-weight:680}.aac-session-badge{display:inline-flex;align-items:center;gap:6px;margin-left:12px;padding:3px 8px;border:1px solid var(--aac-border);border-radius:4px;color:var(--aac-muted);font-size:11px;vertical-align:middle}.aac-session-badge:before{content:"";width:6px;height:6px;border-radius:50%;background:var(--aac-success)}.aac-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;justify-content:flex-end}.aac-btn{appearance:none;border:1px solid var(--aac-border-strong);background:transparent;color:var(--aac-text);border-radius:5px;padding:7px 11px;cursor:pointer;transition:background .15s,border-color .15s,color .15s;font-size:12px}.aac-btn:hover{background:var(--aac-surface-3);border-color:var(--aac-brand)}.aac-btn:disabled{opacity:.45;cursor:not-allowed}.aac-btn:focus-visible,.aac-tab:focus-visible,.aac-task:focus-visible,.aac-input:focus-visible,.aac-select:focus-visible,.aac-textarea:focus-visible{outline:2px solid var(--aac-brand);outline-offset:2px}.aac-btn-primary{border-color:var(--aac-brand-strong);background:var(--aac-brand-strong);color:#fff;font-weight:650}.aac-btn-primary:hover{background:var(--aac-brand);border-color:var(--aac-brand)}.aac-btn-danger{color:var(--aac-danger)}.aac-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0 12px}.aac-breadcrumb{color:var(--aac-muted);font-size:12px}.aac-breadcrumb strong{color:var(--aac-text);font-weight:600}.aac-filter-row{display:flex;gap:5px;overflow:auto;padding-bottom:2px}.aac-tab{border:1px solid transparent;background:transparent;color:var(--aac-muted);border-radius:5px;padding:5px 8px;white-space:nowrap;cursor:pointer;font-size:11px}.aac-tab:hover{background:var(--aac-surface-2);color:var(--aac-text)}.aac-tab[data-active=true]{border-color:var(--aac-border-strong);background:var(--aac-surface-3);color:var(--aac-text);font-weight:600}.aac-summary{display:grid;grid-template-columns:minmax(0,1fr) repeat(4,minmax(105px,150px));gap:1px;border:1px solid var(--aac-border);background:var(--aac-border);border-radius:7px;overflow:hidden;margin-bottom:14px}.aac-summary-main,.aac-summary-stat{background:var(--aac-surface);padding:14px 16px}.aac-summary-main{min-width:0}.aac-summary-kicker{color:var(--aac-faint);font-size:10px;letter-spacing:.08em;text-transform:uppercase}.aac-summary-title{margin:3px 0 6px;font-size:17px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-summary-note{color:var(--aac-muted);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-summary-progress{height:3px;background:var(--aac-surface-3);margin-top:11px;border-radius:2px;overflow:hidden}.aac-summary-progress span{display:block;height:100%;background:var(--aac-brand-strong)}.aac-summary-stat{display:flex;flex-direction:column;justify-content:center;gap:2px}.aac-summary-stat small{color:var(--aac-faint);font-size:10px}.aac-summary-stat strong{font-size:16px;font-weight:650}.aac-layout{display:grid;grid-template-columns:250px minmax(0,1fr);gap:12px;align-items:start}.aac-panel{border:1px solid var(--aac-border);background:var(--aac-surface);border-radius:7px;min-width:0}.aac-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 14px;border-bottom:1px solid var(--aac-border)}.aac-panel-title{margin:0;font-size:12px;font-weight:650}.aac-panel-meta{color:var(--aac-faint);font-size:11px}.aac-task-list{display:flex;flex-direction:column;gap:5px;padding:8px}.aac-task{display:block;width:100%;text-align:left;border:1px solid transparent;background:transparent;color:var(--aac-text);border-radius:5px;padding:10px;cursor:pointer}.aac-task:hover{background:var(--aac-surface-2);border-color:var(--aac-border)}.aac-task[data-active=true]{background:var(--aac-surface-3);border-color:var(--aac-brand-strong)}.aac-task-title{display:block;font-size:12px;font-weight:600;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-task-top{display:flex;align-items:center;gap:7px}.aac-task-tag{margin-left:auto;flex:none;color:var(--aac-brand);font-size:10px}.aac-task-summary{display:flex;gap:9px;color:var(--aac-muted);font-size:10px;margin-top:7px}.aac-progress{height:3px;background:var(--aac-surface-3);border-radius:2px;overflow:hidden;margin-top:8px}.aac-progress span{display:block;height:100%;background:var(--aac-brand-strong)}.aac-empty{padding:24px 16px;color:var(--aac-muted);text-align:center}.aac-empty strong{display:block;color:var(--aac-text);margin-bottom:5px}.aac-content{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;align-items:start}.aac-primary{display:flex;flex-direction:column;gap:12px}.aac-flow{padding-bottom:14px}.aac-flow-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:15px 16px;border-bottom:1px solid var(--aac-border)}.aac-flow-heading{min-width:0}.aac-flow-heading h2{margin:0;font-size:15px}.aac-flow-heading p{margin:4px 0 0;color:var(--aac-muted);font-size:12px}.aac-flow-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.aac-stage-list{padding:14px 16px 4px}.aac-stage{position:relative;display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:54px}.aac-stage:not(:last-child):after{content:"";position:absolute;left:13px;top:35px;width:1px;height:38px;background:var(--aac-border)}.aac-stage-index{display:grid;place-items:center;width:27px;height:27px;border:1px solid var(--aac-border-strong);border-radius:50%;color:var(--aac-muted);font-size:11px;z-index:1;background:var(--aac-surface)}.aac-stage[data-state=ready] .aac-stage-index{border-color:var(--aac-brand);color:var(--aac-brand);box-shadow:0 0 0 3px rgba(79,140,255,.12)}.aac-stage[data-state=done] .aac-stage-index{border-color:var(--aac-success);color:var(--aac-success)}.aac-stage-title{font-size:12px;font-weight:600}.aac-stage-sub{display:block;margin-top:2px;color:var(--aac-faint);font-size:11px}.aac-status{font-size:10px;color:var(--aac-faint);white-space:nowrap}.aac-stage[data-state=ready] .aac-status{color:var(--aac-brand)}.aac-stage[data-state=done] .aac-status{color:var(--aac-success)}.aac-next{margin:8px 16px 0;padding:13px;border:1px solid var(--aac-brand-strong);background:rgba(79,140,255,.08);border-radius:5px}.aac-next-label{display:block;color:var(--aac-brand);font-size:10px;font-weight:650;letter-spacing:.06em;text-transform:uppercase}.aac-next-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}.aac-next-row strong{font-size:13px}.aac-collab{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:14px 16px}.aac-collab-card{min-width:0;padding:10px;border:1px solid var(--aac-border);border-radius:5px;background:var(--aac-surface-2)}.aac-collab-card b{display:block;font-size:11px}.aac-collab-card span{display:block;margin-top:4px;color:var(--aac-muted);font-size:10px;line-height:1.4}.aac-inspector .aac-panel{margin-bottom:12px}.aac-inspector{min-width:0}.aac-gate-list{display:flex;flex-direction:column;gap:1px;padding:7px}.aac-gate{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:8px;align-items:center;padding:9px 7px;border-radius:4px}.aac-gate:hover{background:var(--aac-surface-2)}.aac-gate-index{display:grid;place-items:center;width:20px;height:20px;border:1px solid var(--aac-border-strong);border-radius:4px;color:var(--aac-muted);font-size:10px}.aac-gate[data-state=pass] .aac-gate-index{border-color:var(--aac-success);color:var(--aac-success)}.aac-gate-name{font-size:11px;font-weight:600}.aac-gate-ref{display:block;margin-top:2px;color:var(--aac-faint);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-gate-state{font-size:10px;color:var(--aac-faint)}.aac-gate[data-state=pass] .aac-gate-state{color:var(--aac-success)}.aac-evidence{padding:12px 13px;border-top:1px solid var(--aac-border)}.aac-evidence h3,.aac-block h3{margin:0 0 8px;font-size:11px}.aac-field{display:flex;flex-direction:column;gap:5px;margin-bottom:8px}.aac-label{color:var(--aac-muted);font-size:10px}.aac-input,.aac-select,.aac-textarea{width:100%;border:1px solid var(--aac-border-strong);background:var(--aac-bg);color:var(--aac-text);border-radius:4px;padding:7px 8px;font-size:11px}.aac-textarea{min-height:70px;resize:vertical;line-height:1.45}.aac-evidence .aac-btn{width:100%}.aac-artifacts{display:flex;flex-wrap:wrap;gap:5px;padding:11px 13px}.aac-artifact{padding:4px 6px;border:1px solid var(--aac-border);border-radius:3px;color:var(--aac-muted);font:10px ui-monospace,SFMono-Regular,Consolas,monospace}.aac-block{padding:13px;border-top:1px solid var(--aac-border)}.aac-block:first-child{border-top:0}.aac-actions-stack{display:flex;flex-direction:column;gap:6px}.aac-actions-stack .aac-btn{text-align:left}.aac-note{padding:10px 12px;border-left:2px solid var(--aac-warning);background:rgba(231,173,85,.08);color:var(--aac-muted);font-size:11px}.aac-form-panel{max-width:900px;margin:0 auto}.aac-form-panel .aac-panel-body{padding:16px}.aac-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.aac-form-grid .aac-field:first-child{grid-column:1/-1}.aac-form-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:14px}.aac-mode-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.aac-mode{border:1px solid var(--aac-border);background:var(--aac-surface-2);color:var(--aac-text);border-radius:4px;padding:8px;text-align:left;cursor:pointer}.aac-mode[data-active=true]{border-color:var(--aac-brand);background:rgba(79,140,255,.1)}.aac-mode strong,.aac-mode small{display:block}.aac-mode strong{font-size:11px}.aac-mode small{margin-top:2px;color:var(--aac-muted);font-size:10px}.aac-toast{position:fixed;right:22px;bottom:22px;padding:9px 12px;border:1px solid var(--aac-border-strong);background:var(--aac-surface-3);border-radius:5px;color:var(--aac-text);box-shadow:var(--aac-shadow);font-size:12px;z-index:5}.aac-session-tab{height:100%;overflow:auto}.aac-session-shell{padding:15px}.aac-session-head{padding-bottom:13px;border-bottom:1px solid var(--aac-border)}.aac-session-kicker{color:var(--aac-brand);font-size:10px;letter-spacing:.12em;font-weight:700}.aac-session-title{margin:5px 0 0;font-size:16px}.aac-session-goal{margin:7px 0 0;color:var(--aac-muted);font-size:12px;line-height:1.45}.aac-session-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0}.aac-session-stat{padding:9px;border:1px solid var(--aac-border);border-radius:4px;background:var(--aac-surface)}.aac-session-stat small,.aac-session-stat strong{display:block}.aac-session-stat small{color:var(--aac-faint);font-size:10px}.aac-session-stat strong{margin-top:3px;font-size:13px}.aac-session-next{padding:11px;border:1px solid var(--aac-brand-strong);background:rgba(79,140,255,.08);border-radius:4px}.aac-session-next span{display:block;color:var(--aac-muted);font-size:11px;margin-bottom:8px}.aac-session-next .aac-btn{width:100%}.aac-session-actions{display:flex;gap:6px;margin-top:8px}.aac-session-actions .aac-btn{flex:1}.aac-session-rule{margin-top:13px;padding:10px;border:1px solid var(--aac-border);color:var(--aac-muted);font-size:11px;line-height:1.5}.aac-session-foot{margin-top:12px;color:var(--aac-faint);font-size:10px}.aac-session-open{position:fixed;top:108px;right:82px;z-index:10000;appearance:none;border:1px solid var(--aac-brand-strong);background:var(--aac-surface-2);color:var(--aac-brand);border-radius:5px;padding:7px 11px;cursor:pointer;font-size:12px;box-shadow:0 4px 14px rgba(0,0,0,.22)}.aac-session-open:hover{border-color:var(--aac-brand);background:var(--aac-surface-3)}
      .aac-autonomy{margin-bottom:12px}.aac-autonomy-form{display:flex;gap:8px;padding:12px 14px;border-bottom:1px solid var(--aac-border)}.aac-autonomy-form .aac-input{flex:1}.aac-autonomy-run{padding:12px 14px}.aac-autonomy-summary{display:flex;justify-content:space-between;gap:10px;align-items:center;color:var(--aac-muted);font-size:11px}.aac-autonomy-summary strong{color:var(--aac-text);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.aac-agent-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:10px}.aac-agent-card{display:flex;flex-direction:column;gap:3px;padding:9px;border:1px solid var(--aac-border);border-radius:5px;background:var(--aac-surface-2)}.aac-agent-card[data-winner=true]{border-color:var(--aac-success);box-shadow:0 0 0 1px rgba(77,204,145,.16)}.aac-agent-card b{font-size:11px}.aac-agent-card span,.aac-agent-card small{color:var(--aac-muted);font-size:10px}.aac-agent-card strong{color:var(--aac-brand);font-size:15px}.aac-autonomy-foot{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;color:var(--aac-faint);font-size:10px}.aac-autonomy-foot span:first-child{color:var(--aac-warning)}
      @media(max-width:1120px){.aac-content{grid-template-columns:minmax(0,1fr) 280px}.aac-layout{grid-template-columns:220px minmax(0,1fr)}.aac-inspector{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:12px}.aac-inspector .aac-panel{margin-bottom:0}.aac-summary{grid-template-columns:minmax(0,1fr) repeat(3,120px)}.aac-summary-stat:last-child{display:none}}
      @media(max-width:760px){.aac-agent-grid{grid-template-columns:1fr}.aac-autonomy-form{flex-direction:column}.aac-autonomy-summary{align-items:flex-start;flex-direction:column}.aac-content{grid-template-columns:1fr}.aac-shell{padding:14px 12px 28px}.aac-topbar,.aac-toolbar{align-items:flex-start;flex-direction:column}.aac-actions{justify-content:flex-start}.aac-summary{grid-template-columns:1fr 1fr}.aac-summary-main{grid-column:1/-1}.aac-layout{grid-template-columns:1fr}.aac-inspector{display:block}.aac-inspector .aac-panel{margin-bottom:12px}.aac-collab{grid-template-columns:1fr}.aac-form-grid{grid-template-columns:1fr}.aac-form-grid .aac-field:first-child{grid-column:auto}.aac-mode-grid{grid-template-columns:1fr}.aac-flow-head{flex-direction:column}.aac-flow-actions{justify-content:flex-start}}
    `

    const safeParse = (value) => { try { return JSON.parse(value) } catch { return null } }
    const cleanGoal = (value, category = 'feature') => {
      let goal = typeof value === 'string' ? value.trim() : ''
      goal = goal.split(/\\n|\r?\n/)[0].replace(/^#+\s*/, '').trim()
      const label = LABELS[category]
      if (label) while (goal.startsWith(`${label}：`)) goal = goal.slice(label.length + 1).trim()
      return goal || '未命名工程任务'
    }
    const demoTask = () => ({
      id: 'demo-ai-coach', goal: '为 DSH 插件增加 AI 教 AI 的任务教练', category: 'evolution', mode: 'coach', createdAt: new Date().toISOString(),
      stages: STAGE_MAP.evolution.map((title, index) => ({ title, status: index === 0 ? 'ready' : 'pending' })),
      gates: GATE_MAP.evolution.map((title) => ({ title, status: 'pending', evidence: null })),
      acceptance: ['支持七类 AI 工程教学任务', '任务有阶段、Gate 和证据记录', '成功经验可导出为 Skill'], allowedPaths: ['plugins/ai-agent-coach/**'], artifacts: ARTIFACT_MAP.evolution,
      contract: '这是一个演示任务：请按阶段推进，提交每个 Gate 的真实证据后才能完成。',
    })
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
    const writeTasks = (tasks) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)) } catch { /* storage is optional */ } }
    const readAutonomyRuns = () => { if (typeof localStorage === 'undefined') return []; const value = safeParse(localStorage.getItem(AUTONOMY_STORAGE_KEY) || ''); return Array.isArray(value) ? value : [] }
    const writeAutonomyRuns = (runs) => { try { localStorage.setItem(AUTONOMY_STORAGE_KEY, JSON.stringify(runs.slice(0, 20))) } catch { /* storage is optional */ } }
    const classifyGoalLocal = (goal) => {
      const rules = [{ id: 'requirements', words: ['需求', '用户故事', '验收', '产品', '规则'] }, { id: 'skill', words: ['skill', '技能', '提示词', '教学'] }, { id: 'mcp', words: ['mcp', 'schema', '工具调用', '权限'] }, { id: 'operations', words: ['运维', '监控', '告警', '故障', '日志', '恢复', '回滚'] }, { id: 'deployment', words: ['部署', '上线', '发布', '灰度', '生产'] }, { id: 'verification', words: ['验证', '测试', '回归', '检查', '质量'] }]
      const matches = rules.map((rule) => ({ ...rule, hits: rule.words.filter((word) => goal.toLocaleLowerCase().includes(word.toLocaleLowerCase())) })).filter((item) => item.hits.length).sort((a, b) => b.hits.length - a.hits.length)
      const primary = matches[0]?.id || 'feature'
      return { category: primary, label: AUTONOMY_LABELS[primary], confidence: matches.length ? Math.min(98, 62 + matches[0].hits.length * 12) : 55, signals: matches[0]?.hits || [] }
    }
    const runAutonomyLocal = (goal) => {
      const classification = classifyGoalLocal(goal)
      const strategies = ['反例优先', '最小改动', '证据增强', '架构重组', '对抗评审']
      const candidates = strategies.slice(0, 3).map((strategy, index) => ({ id: `agent-${index + 1}`, agent: `独立 Agent ${index + 1}`, strategy, score: Math.max(52, 84 - index * 9), status: '候选中', evidence: '等待原始证据' }))
      const sorted = [...candidates].sort((a, b) => b.score - a.score)
      const winner = sorted[0]
      return { id: `run-${Date.now()}`, goal, classification, phase: '裁判评分', candidates: sorted.map((item, index) => ({ ...item, rank: index + 1, status: index === 0 ? '胜者 / 待自检' : '本轮淘汰' })), winner: { ...winner, status: '自检中' }, selfCheck: { status: '待独立 Gate', checks: ['目标覆盖', '证据完整', '范围受控', '负向场景', '回滚条件'] }, repair: '如任一检查失败，自动生成下一轮变异，不把自检当作通过。', learning: '保留本轮排名、淘汰原因和变异策略；只学习可复核记录。', createdAt: new Date().toISOString() }
    }
    const createTask = ({ goal, category, mode, acceptance, allowedPaths }) => ({
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, goal: goal.trim(), category, mode, createdAt: new Date().toISOString(),
      stages: STAGE_MAP[category].map((title, index) => ({ title, status: index === 0 ? 'ready' : 'pending' })), gates: GATE_MAP[category].map((title) => ({ title, status: 'pending', evidence: null })),
      acceptance: acceptance.split('\n').map((line) => line.trim()).filter(Boolean), allowedPaths: allowedPaths.split('\n').map((line) => line.trim()).filter(Boolean), artifacts: ARTIFACT_MAP[category], contract: '',
    })
    const progressOf = (task) => { const done = (task?.stages || []).filter((item) => item.status === 'done').length; return task?.stages?.length ? Math.round((done / task.stages.length) * 100) : 0 }
    const scoreOf = (task) => { const passed = (task?.gates || []).filter((item) => item.status === 'pass' && item.evidence?.ref && item.evidence?.note).length; return task?.gates?.length ? Math.round((passed / task.gates.length) * 100) : 0 }
    const nextStageIndex = (task) => (task?.stages || []).findIndex((stage) => stage.status !== 'done')
    const taskComplete = (task) => Boolean(task?.stages?.length) && task.stages.every((stage) => stage.status === 'done') && scoreOf(task) === 100
    const copyText = async (value) => { if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); return true } return false }
    const contractMarkdown = (task) => `# ${LABELS[task.category]}：${task.goal}\n\n- 模式：${MODE_LABELS[task.mode]}\n- 范围：${task.allowedPaths?.join('、') || '待声明'}\n\n## 阶段\n${(task.stages || []).map((item, index) => `${index + 1}. ${item.title}`).join('\n')}\n\n## Gate\n${(task.gates || []).map((item) => `- [${item.status === 'pass' && item.evidence?.ref ? 'x' : ' '}] ${item.title}`).join('\n')}\n\n## 验收标准\n${(task.acceptance || []).map((item) => `- [ ] ${item}`).join('\n') || '- [ ] 由任务启动前补充'}\n\n## 交付物\n${(task.artifacts || []).map((item) => `- ${item}`).join('\n')}`
    const promptPack = (task) => {
      const stages = (task.stages || []).map((stage, index) => `${index + 1}. ${stage.title}（${stage.status === 'done' ? '已完成' : stage.status === 'ready' ? '进行中' : '待开始'}）`).join('\n')
      const gates = (task.gates || []).map((gate) => `- ${gate.title}（${gate.status === 'pass' && gate.evidence?.ref ? '已通过且有证据' : '未通过/待证据'}）`).join('\n')
      const contract = contractMarkdown(task)
      return {
        coach: `你是 AI 工程教练。目标：${task.goal}\n\n阶段：\n${stages}\n\nGate：\n${gates}\n\n重要：禁止把待开始或待证据项说成已完成；每次只推进一个阶段，必须引用真实证据。先让学员复述目标、列出未决问题和第一阶段计划。`,
        learner: `你是学员 AI。请按以下契约逐阶段执行：\n${contract}\n\n这是唯一状态来源。每个 Gate 必须提交 gateId、status、note、evidenceRef；没有证据就返回 blocked，不要伪造 pass。先只处理第一个进行中/待开始阶段。`,
        reviewer: `你是独立评审 AI。只核对原始证据，不相信学员自报。契约：\n${contract}\n\n检查每个 Gate 的精确名称、证据引用、范围、负向场景和回滚证据，并输出 invalid/pass/fail/blocked。`,
        arena: `让至少两个 AI 独立解决目标：${task.goal}。由强模型裁判按正确性、完整性、证据、安全、清晰度评分，末尾淘汰并让胜者变异；保留每轮排名、淘汰原因与变异历史。`,
      }
    }
    const skillMarkdown = (task) => `---\nname: ${task.category}-task-coach\ndescription: 由 AI 工程教练沉淀的可复用任务流程。\n---\n\n# ${task.goal}\n\n## 操作步骤\n${(task.stages || []).map((item, index) => `${index + 1}. ${item.title}`).join('\n')}\n\n## 必须验收\n${(task.gates || []).map((item) => `- ${item.title}`).join('\n')}\n\n## 安全边界\n- 不把自报完成当成验收证据。\n- 涉及生产操作时先 dry-run、预发布和回滚演练。\n`

    function openCoachTab() {
      try {
        const liveSidebar = pluginContext?.get?.('sidebarRight') || rightSidebarBridge
        if (typeof liveSidebar?.openTab === 'function') { liveSidebar.openTab(COACH_TAB_KIND); return true }
        if (typeof liveSidebar?.openTabIn === 'function' && currentSessionId) { liveSidebar.openTabIn(currentSessionId, COACH_TAB_KIND, { revealIfOpened: true }); return true }
        if (typeof liveSidebar?.open === 'function') { liveSidebar.open(COACH_TAB_KIND); return true }
        if (typeof liveSidebar?.setTab === 'function') { liveSidebar.setTab(COACH_TAB_KIND); return true }
        if (typeof openRightbar === 'function') { openRightbar(true, false); return true }
      } catch { /* fallback to main coach panel */ }
      layoutBridge?.selectPanel?.('conversation')
      return false
    }
    function sendToCurrentConversation(prompt) {
      const actions = composerBridge.current
      if (!actions || typeof actions.submit !== 'function') { composerBridge.pending = prompt; layoutBridge?.selectPanel?.('conversation'); return false }
      try {
        if (typeof actions.setDraft === 'function') actions.setDraft(prompt)
        else if (typeof actions.insertText === 'function') actions.insertText(prompt, typeof actions.captureInsertion === 'function' ? actions.captureInsertion() : undefined)
        else { composerBridge.pending = prompt; layoutBridge?.selectPanel?.('conversation'); return false }
        actions.submit(); return true
      } catch { composerBridge.pending = prompt; layoutBridge?.selectPanel?.('conversation'); return false }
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
        if (update.type === 'evidence') return { ...task, gates: task.gates.map((gate, index) => index === update.gateIndex ? { ...gate, status: 'pass', evidence: update.evidence } : gate) }
        return task
      })
    }

    function AutonomyPanel({ runs, onRun }) {
      const [goal, setGoal] = useState('')
      const latest = runs[0]
      const submit = (event) => { event.preventDefault(); if (!goal.trim()) return; onRun(goal.trim()); setGoal('') }
      return h('section', { className: 'aac-panel aac-autonomy' },
        h('div', { className: 'aac-panel-head' }, h('div', null, h('h2', { className: 'aac-panel-title' }, '一句话 AI 教 AI'), h('span', { className: 'aac-panel-meta' }, '分类 → 多 Agent → 裁判 → 淘汰 → 自检')), h('span', { className: 'aac-panel-meta' }, latest ? `最近运行 ${new Date(latest.createdAt).toLocaleTimeString()}` : '待启动')),
        h('form', { className: 'aac-autonomy-form', onSubmit: submit }, h('input', { className: 'aac-input', value: goal, onChange: (event) => setGoal(event.target.value), placeholder: '例如：为 MCP 接口增加权限校验并上线灰度', 'aria-label': '一句话工程目标' }), h('button', { className: 'aac-btn aac-btn-primary', type: 'submit' }, '启动自主编排')),
        latest ? h('div', { className: 'aac-autonomy-run' }, h('div', { className: 'aac-autonomy-summary' }, h('strong', null, latest.goal), h('span', null, `${latest.classification.label} · 置信度 ${latest.classification.confidence}% · ${latest.phase}`)), h('div', { className: 'aac-agent-grid' }, latest.candidates.map((candidate) => h('div', { className: 'aac-agent-card', 'data-winner': candidate.rank === 1, key: candidate.id }, h('b', null, candidate.agent), h('span', null, candidate.strategy), h('strong', null, `${candidate.score} 分`), h('small', null, candidate.status)))), h('div', { className: 'aac-autonomy-foot' }, h('span', null, `自检：${latest.selfCheck.status}`), h('span', null, `学习：${latest.learning}`), h('span', null, latest.repair))) : h('div', { className: 'aac-empty' }, h('strong', null, '尚未启动自主编排'), '输入一句话，系统会先分类，再生成独立候选和裁判流程。')
      )
    }
    function TaskRow({ task, active, onClick }) {
      return h('button', { className: 'aac-task', 'data-active': active, onClick, type: 'button', 'aria-label': `查看任务：${task.goal}` },
        h('div', { className: 'aac-task-top' }, h('span', { className: 'aac-task-title' }, task.goal), h('span', { className: 'aac-task-tag' }, LABELS[task.category])),
        h('div', { className: 'aac-task-summary' }, h('span', null, MODE_LABELS[task.mode]), h('span', null, `阶段 ${progressOf(task)}%`), h('span', null, `Gate ${scoreOf(task)}%`)),
        h('div', { className: 'aac-progress', 'aria-label': `阶段完成度 ${progressOf(task)}%` }, h('span', { style: { width: `${progressOf(task)}%` } })))
    }
    function StageFlow({ task, currentStage, onAdvance }) {
      return h('div', { className: 'aac-panel aac-flow' },
        h('div', { className: 'aac-flow-head' }, h('div', { className: 'aac-flow-heading' }, h('h2', null, '执行流程'), h('p', null, '一次只推进一个阶段，完成后由证据 Gate 接管。')), h('div', { className: 'aac-flow-actions' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(task).coach) }, '发给教练'), h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(task).arena) }, '启动竞技场'))),
        h('div', { className: 'aac-stage-list' }, task.stages.map((stage, index) => h('div', { className: 'aac-stage', 'data-state': stage.status, key: `${task.id}-stage-${index}` }, h('span', { className: 'aac-stage-index' }, stage.status === 'done' ? '✓' : index + 1), h('div', null, h('span', { className: 'aac-stage-title' }, stage.title), h('span', { className: 'aac-stage-sub' }, stage.status === 'ready' ? '当前阶段：需要真实工作记录' : stage.status === 'done' ? '已记录完成状态' : '等待前一阶段完成')), h('span', { className: 'aac-status' }, stage.status === 'done' ? '已完成' : stage.status === 'ready' ? '进行中' : '待开始')))),
        h('div', { className: 'aac-next' }, h('span', { className: 'aac-next-label' }, 'Next action'), h('div', { className: 'aac-next-row' }, h('strong', null, currentStage >= 0 ? task.stages[currentStage].title : '流程已完成'), h('button', { className: 'aac-btn aac-btn-primary', type: 'button', disabled: currentStage < 0, onClick: onAdvance }, currentStage < 0 ? '已完成' : '标记阶段完成'))),
        h('div', { className: 'aac-collab' }, h('div', { className: 'aac-collab-card' }, h('b', null, '教练'), h('span', null, '拆解问题、控制节奏')), h('div', { className: 'aac-collab-card' }, h('b', null, '学员'), h('span', null, '执行任务、提交证据')), h('div', { className: 'aac-collab-card' }, h('b', null, '独立评审'), h('span', null, '不接受自报完成')))
      )
    }
    function GateInspector({ task, onUpdate }) {
      const [evidenceGate, setEvidenceGate] = useState('')
      const [evidenceRef, setEvidenceRef] = useState('')
      const [evidenceNote, setEvidenceNote] = useState('')
      const submitEvidence = (event) => {
        event.preventDefault()
        if (!evidenceGate || !evidenceRef.trim() || !evidenceNote.trim()) return
        onUpdate({ type: 'evidence', gateIndex: Number(evidenceGate), evidence: { ref: evidenceRef.trim(), note: evidenceNote.trim() } })
        setEvidenceGate(''); setEvidenceRef(''); setEvidenceNote('')
      }
      return h('div', { className: 'aac-inspector' },
        h('section', { className: 'aac-panel' }, h('div', { className: 'aac-panel-head' }, h('h2', { className: 'aac-panel-title' }, '独立 Gate'), h('span', { className: 'aac-panel-meta' }, `${scoreOf(task)}%`)), h('div', { className: 'aac-gate-list' }, task.gates.map((gate, index) => h('div', { className: 'aac-gate', 'data-state': gate.status, key: `${task.id}-gate-${index}` }, h('span', { className: 'aac-gate-index' }, gate.status === 'pass' ? '✓' : index + 1), h('div', null, h('span', { className: 'aac-gate-name' }, gate.title), gate.evidence?.ref ? h('span', { className: 'aac-gate-ref' }, gate.evidence.ref) : null), h('span', { className: 'aac-gate-state' }, gate.status === 'pass' ? '通过' : gate.status === 'fail' ? '失败' : '待验收')))), h('form', { className: 'aac-evidence', onSubmit: submitEvidence }, h('h3', null, '提交可复核证据'), h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, 'Gate'), h('select', { className: 'aac-select', value: evidenceGate, onChange: (event) => setEvidenceGate(event.target.value) }, h('option', { value: '' }, '选择待验收 Gate'), task.gates.map((gate, index) => h('option', { value: index, key: `${task.id}-evidence-${index}`, disabled: gate.status === 'pass' }, `${gate.title}${gate.status === 'pass' ? '（已提交）' : ''}`)))), h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '证据引用'), h('input', { className: 'aac-input', value: evidenceRef, onChange: (event) => setEvidenceRef(event.target.value), placeholder: 'test://run/123' })), h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '评审备注'), h('textarea', { className: 'aac-textarea', value: evidenceNote, onChange: (event) => setEvidenceNote(event.target.value), placeholder: '评审者实际核对了什么？' })), h('button', { className: 'aac-btn aac-btn-primary', type: 'submit' }, '记录证据并通过'))),
        h('section', { className: 'aac-panel' }, h('div', { className: 'aac-panel-head' }, h('h2', { className: 'aac-panel-title' }, '交付物'), h('span', { className: 'aac-panel-meta' }, `${task.artifacts.length} 项`)), h('div', { className: 'aac-artifacts' }, task.artifacts.map((artifact) => h('span', { className: 'aac-artifact', key: artifact }, artifact)))),
        h('section', { className: 'aac-panel' }, h('div', { className: 'aac-block' }, h('h3', null, '智能体结论'), h('div', { className: 'aac-note' }, scoreOf(task) === 100 ? '评审通过：全部 Gate 都有证据。' : '待证据：教练不会把自报完成当成结论。')), h('div', { className: 'aac-block' }, h('h3', null, '竞技场规则'), h('p', { className: 'aac-panel-meta' }, '候选独立产出 → 裁判评分 → 末尾淘汰 → 胜者变异。淘汰只影响本轮候选，不删除历史。')))
      )
    }
    function Detail({ task, onCopy, onReset, onUpdate, onSend }) {
      if (!task) return h('div', { className: 'aac-panel aac-empty' }, h('strong', null, '选择一个任务开始'), '创建任务后，这里会显示执行流程、Gate 和交付物。')
      const currentStage = nextStageIndex(task)
      const complete = taskComplete(task)
      const actionPanel = h('div', { className: 'aac-panel' },
        h('div', { className: 'aac-panel-head' }, h('h2', { className: 'aac-panel-title' }, '操作'), h('span', { className: 'aac-panel-meta' }, complete ? '任务已完成' : '可复制或发送')),
        h('div', { className: 'aac-block' }, h('div', { className: 'aac-actions-stack' },
          h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => onSend(promptPack(task).learner, '学员提示') }, '发送学员提示'),
          h('button', { className: 'aac-btn', type: 'button', onClick: () => onSend(promptPack(task).reviewer, '评审提示') }, '请求独立评审'),
          h('button', { className: 'aac-btn', type: 'button', onClick: () => onCopy(contractMarkdown(task)) }, '复制任务契约'),
          h('button', { className: 'aac-btn', type: 'button', onClick: () => onCopy(skillMarkdown(task)) }, '复制可复用 Skill'),
          h('button', { className: 'aac-btn aac-btn-danger', type: 'button', onClick: onReset }, '重置演示任务')
        ))
      )
      return h('div', { className: 'aac-content' }, h('div', { className: 'aac-primary' }, h(StageFlow, { task, currentStage, onAdvance: () => { if (currentStage >= 0) onUpdate({ type: 'stage', stageIndex: currentStage }) } }), actionPanel), h(GateInspector, { task, onUpdate }))
    }
    function NewTaskForm({ onCreated, onCancel }) {
      const [goal, setGoal] = useState(''); const [category, setCategory] = useState('feature'); const [mode, setMode] = useState('coach'); const [acceptance, setAcceptance] = useState('目标行为可被独立验证\n关键失败场景有对应证据'); const [allowedPaths, setAllowedPaths] = useState('')
      const submit = (event) => { event.preventDefault(); if (goal.trim()) onCreated(createTask({ goal, category, mode, acceptance, allowedPaths })) }
      return h('section', { className: 'aac-panel aac-form-panel' },
        h('div', { className: 'aac-panel-head' }, h('h2', { className: 'aac-panel-title' }, '新建教学任务'), h('span', { className: 'aac-panel-meta' }, '先定义契约，再让 AI 执行')),
        h('form', { className: 'aac-panel-body', onSubmit: submit },
          h('div', { className: 'aac-form-grid' },
            h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '目标'), h('textarea', { className: 'aac-textarea', value: goal, onChange: (event) => setGoal(event.target.value), placeholder: '例如：给现有 Node 服务增加带鉴权的 /reports API', required: true })),
            h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '教学类别'), h('select', { className: 'aac-select', value: category, onChange: (event) => setCategory(event.target.value) }, CATEGORIES.slice(1).map((item) => h('option', { value: item.id, key: item.id }, item.label)))),
            h('div', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '执行模式'), h('div', { className: 'aac-mode-grid' }, MODES.map((item) => h('button', { className: 'aac-mode', 'data-active': mode === item.id, type: 'button', onClick: () => setMode(item.id), key: item.id }, h('strong', null, item.label), h('small', null, item.hint))))),
            h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '验收标准（每行一条）'), h('textarea', { className: 'aac-textarea', value: acceptance, onChange: (event) => setAcceptance(event.target.value) })),
            h('label', { className: 'aac-field' }, h('span', { className: 'aac-label' }, '允许路径（每行一条，可选）'), h('textarea', { className: 'aac-textarea', value: allowedPaths, onChange: (event) => setAllowedPaths(event.target.value), placeholder: 'src/routes/**\ntests/**' }))
          ),
          h('div', { className: 'aac-note' }, '安全边界：插件只生成契约和验收记录，不替你修改文件、执行命令或部署。'),
          h('div', { className: 'aac-form-actions' }, h('button', { className: 'aac-btn', type: 'button', onClick: onCancel }, '取消'), h('button', { className: 'aac-btn aac-btn-primary', type: 'submit' }, '创建任务'))
        )
      )
    }
    function CoachComposerDock({ inputActions }) {
      useEffect(() => { composerBridge.current = inputActions; if (composerBridge.pending && inputActions?.submit) { const pending = composerBridge.pending; composerBridge.pending = null; if (typeof inputActions.setDraft === 'function') inputActions.setDraft(pending); else if (typeof inputActions.insertText === 'function') inputActions.insertText(pending, typeof inputActions.captureInsertion === 'function' ? inputActions.captureInsertion() : undefined); inputActions.submit() } return () => { if (composerBridge.current === inputActions) composerBridge.current = null } }, [inputActions])
      return null
    }
    function App() {
      const [sessionId, setSessionId] = useState(sessionBridge.current); const [tasks, setTasks] = useState(() => { const stored = readTasks(); return stored.length ? stored : [demoTask()] }); const [autonomyRuns, setAutonomyRuns] = useState(() => readAutonomyRuns()); const [filter, setFilter] = useState('all'); const [selectedId, setSelectedId] = useState(() => readTasks()[0]?.id || 'demo-ai-coach'); const [creating, setCreating] = useState(false); const [toast, setToast] = useState('')
      useEffect(() => { const listener = () => setSessionId(sessionBridge.current); sessionBridge.listeners.add(listener); return () => sessionBridge.listeners.delete(listener) }, [])
      useEffect(() => { writeTasks(tasks) }, [tasks]); useEffect(() => { if (!selectedId || !tasks.some((task) => task.id === selectedId)) setSelectedId(tasks[0]?.id || 'demo-ai-coach') }, [tasks, selectedId])
      const visible = useMemo(() => filter === 'all' ? tasks : tasks.filter((task) => task.category === filter), [tasks, filter]); const selected = tasks.find((task) => task.id === selectedId) || visible[0] || tasks[0]; const notify = (message) => { setToast(message); setTimeout(() => setToast(''), 1900) }
      const addTask = (task) => { const next = [task, ...tasks.filter((item) => item.id !== 'demo-ai-coach')]; setTasks(next); setSelectedId(task.id); setCreating(false); notify('教学任务已创建') }
      const resetDemo = () => { const realTasks = tasks.filter((task) => task.id !== 'demo-ai-coach'); const hasDemo = tasks.length !== realTasks.length; if (realTasks.length) { setTasks(realTasks); setSelectedId(realTasks[0].id); notify(hasDemo ? '已移除演示任务，保留真实任务' : '当前没有演示任务，真实任务已保留'); return } setTasks([demoTask()]); setSelectedId('demo-ai-coach'); notify(hasDemo ? '已重置演示任务' : '已恢复演示任务') }
      const updateTask = (update) => { setTasks(applyTaskUpdate(tasks, selected?.id, update)); notify(update.type === 'stage' ? '阶段已推进' : 'Gate 证据已记录') }
      const runAutonomy = (goal) => { const next = [runAutonomyLocal(goal), ...autonomyRuns]; setAutonomyRuns(next); writeAutonomyRuns(next); notify('自主编排已启动：分类、候选、裁判和自检已记录') }
      const activeLabel = sessionId ? `当前对话：${sessionId}` : '未绑定对话'
      return h('div', { className: 'aac-root' }, h('div', { className: 'aac-shell' }, h('header', { className: 'aac-topbar' }, h('div', { className: 'aac-brand' }, h('span', { className: 'aac-brand-mark' }, '✦'), h('div', { className: 'aac-brand-copy' }, h('div', { className: 'aac-overline' }, 'AI ENGINEERING COACH'), h('h1', { className: 'aac-title' }, 'AI 教练', h('span', { className: 'aac-session-badge' }, activeLabel)))), h('div', { className: 'aac-actions' }, h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => setCreating(true) }, '+ 新建任务'), h('button', { className: 'aac-btn', type: 'button', onClick: () => openCoachTab() }, '在对话中打开'), h('button', { className: 'aac-btn', type: 'button', onClick: resetDemo }, '清理演示'))), h('div', { className: 'aac-toolbar' }, h('div', { className: 'aac-breadcrumb' }, '工作台 / <strong>教学任务</strong>'), h('nav', { className: 'aac-filter-row', 'aria-label': '教学类别' }, CATEGORIES.map((item) => h('button', { className: 'aac-tab', 'data-active': filter === item.id, type: 'button', onClick: () => setFilter(item.id), key: item.id }, item.label)))), creating ? h(NewTaskForm, { onCreated: addTask, onCancel: () => setCreating(false) }) : selected ? h(React.Fragment, null, h(AutonomyPanel, { runs: autonomyRuns, onRun: runAutonomy }), h('section', { className: 'aac-summary' }, h('div', { className: 'aac-summary-main' }, h('div', { className: 'aac-summary-kicker' }, `${LABELS[selected.category]} · ${MODE_LABELS[selected.mode]}`), h('h2', { className: 'aac-summary-title' }, selected.goal), h('div', { className: 'aac-summary-note' }, nextStageIndex(selected) >= 0 ? `下一步：${selected.stages[nextStageIndex(selected)].title}` : '任务已完成，等待复盘'), h('div', { className: 'aac-summary-progress' }, h('span', { style: { width: `${progressOf(selected)}%` } }))), h('div', { className: 'aac-summary-stat' }, h('small', null, '阶段进度'), h('strong', null, `${progressOf(selected)}%`)), h('div', { className: 'aac-summary-stat' }, h('small', null, 'Gate 证据'), h('strong', null, `${scoreOf(selected)}%`)), h('div', { className: 'aac-summary-stat' }, h('small', null, '协作方式'), h('strong', null, '教练流')), h('div', { className: 'aac-summary-stat' }, h('small', null, '结论'), h('strong', null, scoreOf(selected) === 100 ? '通过' : '待证据'))), h('div', { className: 'aac-layout' }, h('aside', { className: 'aac-panel' }, h('div', { className: 'aac-panel-head' }, h('h2', { className: 'aac-panel-title' }, '我的任务'), h('span', { className: 'aac-panel-meta' }, `${visible.length} 个`)), visible.length ? h('div', { className: 'aac-task-list' }, visible.map((task) => h(TaskRow, { task, active: selected.id === task.id, onClick: () => setSelectedId(task.id), key: task.id }))) : h('div', { className: 'aac-empty' }, h('strong', null, '暂无任务'), '点击右上角创建一个教学任务。')), h('main', null, h(Detail, { task: selected, onCopy: async (value) => notify((await copyText(value)) ? '已复制' : '当前环境不支持剪贴板'), onSend: (value, label) => notify(sendToCurrentConversation(value) ? `${label}已发送` : '已准备提示，请打开一个对话后重试'), onReset: resetDemo, onUpdate: updateTask })))) : h('div', { className: 'aac-panel aac-empty' }, h('strong', null, '暂无可显示的任务'), '点击“新建任务”开始。')), toast ? h('div', { className: 'aac-toast', role: 'status' }, toast) : null)
    }
    function SessionDock(props) { return h(CoachComposerDock, { input: props.input, inputActions: props.inputActions }) }
    let cssInjected = false
    function injectCss() { if (cssInjected || typeof document === 'undefined') return; const style = document.createElement('style'); style.setAttribute('data-dsh-ai-agent-coach', ''); style.textContent = CSS; document.head.appendChild(style); cssInjected = true }
    const name = NAME
    const inject = ['slots']
    function SessionCoachTab({ sessionId }) {
      const [tasks] = useState(() => { const stored = readTasks(); return stored.length ? stored : [demoTask()] })
      useEffect(() => { currentSessionId = sessionId || 'current'; sessionBridge.current = currentSessionId; sessionBridge.listeners.forEach((listener) => listener()); return () => { if (sessionBridge.current === sessionId) { sessionBridge.current = null; currentSessionId = null } } }, [sessionId])
      const selected = tasks.find((task) => task.id !== 'demo-ai-coach') || tasks[0] || demoTask(); const progress = progressOf(selected); const score = scoreOf(selected); const next = nextStageIndex(selected)
      return h('div', { className: 'aac-root aac-session-tab' }, h('div', { className: 'aac-session-shell' }, h('div', { className: 'aac-session-head' }, h('div', { className: 'aac-session-kicker' }, 'CURRENT SESSION'), h('h2', { className: 'aac-session-title' }, '当前对话教练'), h('p', { className: 'aac-session-goal' }, selected.goal)), h('div', { className: 'aac-session-stats' }, h('div', { className: 'aac-session-stat' }, h('small', null, '阶段'), h('strong', null, `${progress}%`)), h('div', { className: 'aac-session-stat' }, h('small', null, 'Gate'), h('strong', null, `${score}%`)), h('div', { className: 'aac-session-stat' }, h('small', null, '下一步'), h('strong', null, next >= 0 ? selected.stages[next].title : '待复盘'))), h('div', { className: 'aac-session-next' }, h('span', null, next >= 0 ? `现在应该做：${selected.stages[next].title}` : '当前任务已完成或等待新任务'), h('button', { className: 'aac-btn aac-btn-primary', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).learner) }, '让 AI 执行下一步')), h('div', { className: 'aac-session-actions' }, h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).reviewer) }, '独立评审'), h('button', { className: 'aac-btn', type: 'button', onClick: () => sendToCurrentConversation(promptPack(selected).arena) }, '启动竞技场')), h('div', { className: 'aac-session-rule' }, '协作链：分类 Agent → 独立候选团队 → 裁判 Agent → 淘汰/变异 → 自检/修复 → 独立 Gate。自检不等于通过；不接受自报完成。'), h('div', { className: 'aac-session-foot' }, `Session ${sessionId || 'current'} · AI Coach`)))
    }
    function CoachGuideIcon() { return h('span', { style: { display: 'inline-grid', placeItems: 'center', width: '18px', height: '18px', border: '1px solid #8ab4ff', borderRadius: '4px', color: '#8ab4ff', fontSize: '11px', fontWeight: 800 } }, '✦') }
    function apply(ctx) {
      pluginContext = ctx
      layoutBridge = ctx?.get?.('layout') || null; openRightbar = typeof layoutBridge?.openRightbar === 'function' ? layoutBridge.openRightbar.bind(layoutBridge) : null; rightSidebarBridge = ctx?.get?.('sidebarRight') || null; rightSidebarTabsBridge = ctx?.get?.('sidebarRightTabs') || null
      if (rightSidebarTabsBridge?.register) rightSidebarTabDispose = rightSidebarTabsBridge.register({ id: COACH_TAB_ID, kind: COACH_TAB_KIND, priority: 'extension', title: () => 'AI 教练', keepMounted: true, guide: [{ id: 'open', order: 15, title: () => 'AI 教练', description: () => '查看当前对话的任务进度、下一步和独立评审', icon: CoachGuideIcon }] })
      injectCss(); if (!ctx?.slots?.inject || !ctx?.slots?.register) return
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, () => h(App, {})))
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: COACH_TAB_KIND }, (props = {}) => h(SessionCoachTab, props)))
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'ai-agent-coach-open', order: -5 }, () => h('button', { className: 'aac-session-open', type: 'button', title: '打开 AI 教练', onClick: () => openCoachTab() }, '✦ AI 教练')))
      ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: COACH_TAB_KIND }, () => h('span', null, 'AI 教练')))
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({ name: 'conversation.input.dock', id: 'ai-agent-coach-composer-bridge', order: 90, label: 'AI 教练' }, (props = {}) => h(SessionDock, props)))
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 12, label: 'AI 教练' }, (owner = {}) => h('span', { className: 'aac-panel-mark', 'aria-hidden': 'true', style: { display: 'inline-grid', placeItems: 'center', width: `${owner.size || 18}px`, height: `${owner.size || 18}px`, border: '1px solid #8ab4ff', borderRadius: '4px', color: '#8ab4ff', fontSize: `${Math.max(10, Math.round((owner.size || 18) * .58))}px`, fontWeight: 800 } }, '✦')))
    }
    module.exports = { name, inject, apply }
    return module.exports
  }
})
