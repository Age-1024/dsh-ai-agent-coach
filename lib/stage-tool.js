import { createStageReport } from './stage-records.js'
export function stageReportTool(resolveProjections) {
  return {
    name: 'coach_stage_report',
    description: '记录当前主会话某个契约阶段的执行报告、证据引用或阻塞。严格绑定当前契约哈希和阶段ID；自报不等于独立验收，不执行命令、不修改文件、不扩张权限。',
    parameters: {
      contractHash: { type: 'string', required: true, description: '当前已持久契约的完整SHA256哈希' },
      stageId: { type: 'string', required: true, description: '当前契约的精确阶段ID' },
      status: { type: 'string', required: true, enum: ['in_progress', 'reported', 'blocked', 'failed'], description: '进行中、已报告待核验、阻塞或失败；不能自报验收pass' },
      note: { type: 'string', required: true, description: '本阶段实际工作、错误或阻塞说明' },
      evidenceRef: { type: 'string', description: '真实产物/命令结果引用；reported无引用会记录为blocked' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' }, report: { type: 'object', additionalProperties: true }, coachRecord: { type: 'object', additionalProperties: true } }, required: ['text', 'report', 'coachRecord'] },
      render: (_args, value) => [{ type: 'text', text: value?.text || '' }],
      presentationMeta: (_args, value) => value?.coachRecord?.kind === 'stage-report' ? { coachRecord: value.coachRecord } : { coachReadOnly: true },
    },
    execute: async (args, exec) => {
      const blocked = reason => ({ text: `阶段报告未写入：${reason}`, report: { status: 'blocked', reason }, coachRecord: { kind: 'no-op' } })
      const agent = exec?.agent, session = agent?.session
      if (!agent?.id || agent.id === 'current' || session?.id !== agent.id || !session.header || session.header.origin === 'subagent') return blocked('缺少真实用户主会话，不能绑定阶段报告')
      try {
        const projections = exec.ctx?.sessionProjections || resolveProjections?.(exec.ctx)
        if (typeof projections?.stateOf !== 'function') return blocked('会话投影服务不可用')
        const state = projections.stateOf(session, 'coachTask')
        const checked = createStageReport(state, args || {}, agent.id)
        if (!checked.ok) return blocked(checked.reason)
        return { text: `${checked.duplicate ? '阶段报告已存在，未重复追加' : '阶段执行报告已记录'}：${checked.report.stageId} · ${checked.report.status}。${checked.report.note}\n证据引用：${checked.report.evidenceRef || '无'}。这不是独立验收通过。`, report: checked.report, coachRecord: { kind: 'stage-report', stageReport: checked.report } }
      } catch { return blocked('阶段报告读取或验证失败，未写入') }
    },
  }
}
