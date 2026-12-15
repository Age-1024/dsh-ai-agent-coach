// Reconstruct the exact already-issued contract for a bounded Gate review; never writes state.
import assert from 'node:assert/strict'
import { buildTaskContract } from '../../lib/index.js'
const contract = buildTaskContract({ goal: '补齐 AI 教练的原生人工选拔与会话教学闭环', category: 'feature', mode: 'coach', acceptance: [
  '人工评判绑定当前会话、场次、候选版本与真实命令回执；失败不显示已保存',
  '阶段证据与自动指导可追溯，不能冒充独立验收或执行授权',
  '正向、负向、重放和跨会话场景有可复核测试',
], allowedPaths: [
  'E:/Agent/ai-agent-coach/lib/**', 'E:/Agent/ai-agent-coach/client/**', 'E:/Agent/ai-agent-coach/scripts/**',
  'E:/Agent/ai-agent-coach/docs/teaching-loop/**', 'E:/Agent/ai-agent-coach/package.json',
] })
assert.equal(contract.integrity.hash, '3a380146a551d1935f93b52ca879faa8b077978b87f20c611764a290762d0010', 'contract differs from the already-issued exact hash')
console.log(JSON.stringify(contract))
