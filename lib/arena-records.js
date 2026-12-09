import { z } from 'zod'
import { candidateVersionHash, stableDigest, assessBoundGateReport } from './arena-policy.js'

const clone = value => JSON.parse(JSON.stringify(value))
export function snapshotCandidate(candidate) {
  const snapshot = { id: String(candidate.id), agent: candidate.agent || String(candidate.id), output: candidate.output || '',
    evidence: Array.isArray(candidate.evidence) ? candidate.evidence : [], parentId: candidate.parentId || null, mutation: candidate.mutation || null }
  return { ...snapshot, versionHash: candidateVersionHash(snapshot), ...(typeof candidate.judged === 'boolean' ? { judged: candidate.judged } : {}) }
}
export function snapshotComparison(verdict) {
  const x = snapshotCandidate(verdict.x)
  const y = snapshotCandidate(verdict.y)
  return { pair: [x.id, y.id], versions: [x.versionHash, y.versionHash], winner: verdict.winner || null,
    supported: verdict.supported !== false, reason: verdict.reason || '裁判未提供比较理由',
    dimensions: verdict.dimensions || {}, citations: (verdict.citations || []).map(quote => ({ quote, owners: [x, y].filter(candidate => candidate.output.includes(quote)).map(candidate => candidate.id) })),
    attempts: verdict.attempts || [] }
}
const candidateSchema = z.object({ id: z.string(), agent: z.string(), output: z.string(), evidence: z.array(z.string()), parentId: z.string().nullable(), mutation: z.string().nullable(), versionHash: z.string() }).passthrough()
const comparisonSchema = z.object({ pair: z.tuple([z.string(), z.string()]), versions: z.tuple([z.string(), z.string()]), winner: z.string().nullable(), supported: z.boolean(), reason: z.string(),
  dimensions: z.record(z.string(), z.string()), citations: z.array(z.object({ quote: z.string(), owners: z.array(z.string()) })), attempts: z.array(z.object({ text: z.string(), finishReason: z.string().nullable() })) })
export const arenaRunSchema = z.object({
  schema: z.literal('dsh-ai-agent-coach/arena-run/v1'), runId: z.string().min(1), goal: z.string(),
  startedAt: z.number(), finishedAt: z.number(), settings: z.object({ rounds: z.number(), survivorCount: z.number(), mutationCount: z.number(), comparisonBudget: z.number() }),
  status: z.enum(['blocked', 'degraded', 'decided']), execution: z.literal('candidate-text-only'),
  contractId: z.string().nullable(), contractHash: z.string().nullable(), contract: z.unknown().nullable(),
  initialCandidates: z.array(candidateSchema), finalPopulation: z.array(candidateSchema),
  adoptedWinner: candidateSchema.nullable(), directionWinner: candidateSchema.nullable(),
  history: z.array(z.object({ generation: z.number(), comparisonComplete: z.boolean(), candidates: z.array(candidateSchema), comparisons: z.array(comparisonSchema),
    rankings: z.array(z.object({ id: z.string(), agent: z.string(), score: z.number(), versionHash: z.string() }).passthrough()),
    winners: z.array(z.string()), eliminated: z.array(z.object({ id: z.string(), reason: z.string() }).passthrough()), mutations: z.array(candidateSchema),
  }).passthrough()),
  arena: z.object({ status: z.string(), rounds: z.number(), bestAgent: z.string().nullable(), bestScore: z.number().nullable(), decidedAt: z.number().nullable(),
    eliminated: z.number(), mutations: z.number(), judgeMode: z.string(), note: z.string().nullable(), judgedBy: z.string().nullable(), directionOnly: z.boolean(), hardGate: z.unknown().nullable(), runId: z.string() }),
  decisions: z.array(z.object({ at: z.number(), kind: z.string(), agent: z.string().nullable(), reason: z.string(), thinking: z.string().nullable(), score: z.number().nullable(), tokens: z.number().nullable(), run: z.string() }).passthrough()),
  metrics: z.object({ judgeCalls: z.number(), rounds: z.number(), tokens: z.number().nullable() }).passthrough(),
  standard: z.unknown().nullable(), judge: z.unknown(), gateReports: z.array(z.unknown()),
  integrity: z.object({ algorithm: z.literal('sha256'), hash: z.string() }),
})

export function createArenaRun(arena, input = {}) {
  const history = clone(arena.history || [])
  const decisions = []
  for (const round of history) {
    for (const comparison of round.comparisons || []) {
      const winner = round.candidates.find(candidate => candidate.id === comparison.winner)
      decisions.push({ at: round.generation, kind: comparison.supported ? 'judge' : 'comparison-invalid', agent: winner?.agent || null,
        candidateId: winner?.id || null, candidateHash: winner?.versionHash || null, pair: comparison.pair, reason: comparison.reason,
        thinking: JSON.stringify({ dimensions: comparison.dimensions, citations: comparison.citations }), score: null, tokens: null, run: arena.runId })
    }
    if (!round.comparisons?.length) for (const ranking of round.rankings) decisions.push({ at: round.generation, kind: 'reference', agent: ranking.agent,
      candidateId: ranking.id, candidateHash: ranking.versionHash, reason: '没有真实裁判比较，分数仅供参考，未选拔候选', thinking: JSON.stringify(ranking.dimensions || {}), score: ranking.score, tokens: null, run: arena.runId })
    for (const item of round.eliminated) decisions.push({ at: round.generation, kind: 'retire', agent: item.agent || item.id,
      candidateId: item.id, candidateHash: round.candidates.find(candidate => candidate.id === item.id)?.versionHash || null,
      reason: item.reason, thinking: '由本轮加权排名或引用否决规则计算；不是裁判原始理由', score: item.score ?? null, tokens: null, run: arena.runId })
    for (const item of round.mutations) decisions.push({ at: round.generation, kind: 'mutation', agent: item.id,
      candidateId: item.id, candidateHash: item.versionHash || candidateVersionHash(item), reason: item.mutation || '裁判未给出变异策略',
      thinking: `父代 ${item.parentId || '未明确'}；仅为候选文本，未启动学员执行`, score: null, tokens: null, run: arena.runId })
  }
  const summary = { status: arena.status, runId: arena.runId, rounds: history.length,
    bestAgent: arena.best?.agent || null, bestScore: arena.best?.score ?? null, decidedAt: arena.best?.decidedAt ?? null,
    eliminated: history.reduce((count, round) => count + round.eliminated.length, 0), mutations: history.reduce((count, round) => count + round.mutations.length, 0),
    judgeMode: arena.judge.mode, note: arena.blockedReason || arena.judge.degradedReason || null,
    judgedBy: arena.judgedBy || null, directionOnly: arena.judge.directionOnly === true, hardGate: arena.hardGate || null }
  const payload = clone({ schema: 'dsh-ai-agent-coach/arena-run/v1', runId: arena.runId, goal: arena.goal,
    status: arena.status, execution: 'candidate-text-only', startedAt: arena.startedAt || 0, finishedAt: arena.finishedAt || 0,
    settings: { rounds: arena.rounds, survivorCount: arena.survivorCount, mutationCount: arena.mutationCount, comparisonBudget: arena.comparisonBudget || 10 }, contractId: input.contract?.id || null, contractHash: input.contract?.integrity?.hash || null, contract: input.contract || null,
    initialCandidates: (arena.initialCandidates || []).map(snapshotCandidate), finalPopulation: (arena.finalPopulation || []).map(snapshotCandidate),
    adoptedWinner: arena.best ? snapshotCandidate(arena.best) : null, directionWinner: arena.directionWinner ? snapshotCandidate(arena.directionWinner) : null,
    history, arena: summary, decisions, metrics: arena.metrics || { judgeCalls: 0, rounds: 0, tokens: null }, standard: arena.standard || null,
    judge: arena.judge, gateReports: [...(Array.isArray(input.gateReports) ? input.gateReports : []), ...(input.gateReport ? [input.gateReport] : [])] })
  return { ...payload, integrity: { algorithm: 'sha256', hash: stableDigest(payload) } }
}

export function validateArenaRun(input) {
  let serialized
  try { serialized = JSON.stringify(input) } catch { return { ok: false, reason: '完整场次不能序列化' } }
  if (!serialized || Buffer.byteLength(serialized, 'utf8') > 2 * 1024 * 1024) return { ok: false, reason: '场次超过2MB记录上限或无效；不截断候选，拒绝保存' }
  const parsed = arenaRunSchema.safeParse(JSON.parse(serialized))
  if (!parsed.success) return { ok: false, reason: '完整场次记录结构无效' }
  const run = parsed.data
  const plain = { ...run }; delete plain.integrity
  if (stableDigest(plain) !== run.integrity.hash) return { ok: false, reason: '完整场次记录哈希不匹配' }
  if (Buffer.byteLength(JSON.stringify(run), 'utf8') > 2 * 1024 * 1024) return { ok: false, reason: '场次超过2MB记录上限；不截断候选，拒绝保存' }
  if (run.arena.runId !== run.runId || run.arena.status !== run.status || run.arena.rounds !== run.history.length || run.arena.eliminated !== run.history.reduce((count, round) => count + round.eliminated.length, 0) || run.arena.mutations !== run.history.reduce((count, round) => count + round.mutations.length, 0)) return { ok: false, reason: '场次摘要与完整过程不一致' }
  if (run.status !== 'decided' && (run.adoptedWinner || run.arena.bestAgent !== null || run.arena.bestScore !== null)) return { ok: false, reason: '未通过的场次不能声明可采用胜者' }
  if (run.arena.directionOnly && !run.directionWinner) return { ok: false, reason: '方向场次缺少方向候选' }
  if (run.contract !== null && (typeof run.contract !== 'object' || run.contract.id !== run.contractId || (run.contract.integrity?.hash || null) !== run.contractHash) || run.contract === null && (run.contractId !== null || run.contractHash !== null)) return { ok: false, reason: '场次契约声明与快照不一致' }
  const all = [...run.initialCandidates, ...run.finalPopulation, ...run.history.flatMap(round => round.candidates), ...[run.adoptedWinner, run.directionWinner].filter(Boolean)]
  if (all.some(candidate => candidate.versionHash !== candidateVersionHash(candidate))) return { ok: false, reason: '候选版本哈希不匹配' }
  for (const round of run.history) {
    if (new Set(round.candidates.map(candidate => candidate.id)).size !== round.candidates.length) return { ok: false, reason: '同代候选ID重复' }
    if (round.rankings.length !== round.candidates.length || new Set(round.rankings.map(item => item.id)).size !== round.rankings.length) return { ok: false, reason: '排名没有覆盖本代全部候选' }
    if (round.comparisonComplete && (round.comparisons.length !== round.candidates.length * (round.candidates.length - 1) / 2 || round.comparisons.some(item => !item.supported) || new Set(round.comparisons.map(item => JSON.stringify([...item.pair].sort()))).size !== round.comparisons.length)) return { ok: false, reason: '完整比较标记与矩阵不一致' }
    for (const mutation of round.mutations) if (mutation.versionHash !== candidateVersionHash(mutation) || mutation.parentId && !round.winners.includes(mutation.parentId)) return { ok: false, reason: '文本变异版本或父代来源不一致' }
    for (const ranking of round.rankings) if (!round.candidates.some(candidate => candidate.id === ranking.id && candidate.versionHash === ranking.versionHash)) return { ok: false, reason: '排名未绑定本代候选版本' }
    for (const comparison of round.comparisons) {
      if (comparison.pair[0] === comparison.pair[1]) return { ok: false, reason: '比较不能使用同一候选两次' }
      if (comparison.supported && (!comparison.reason.trim() || ![...comparison.pair, 'tie'].includes(comparison.winner) || !['safety', 'correctness', 'evidence', 'completeness', 'clarity'].every(key => [...comparison.pair, 'tie'].includes(comparison.dimensions[key])) || !comparison.citations.length)) return { ok: false, reason: '有效比较缺少理由、引用或完整维度' }
      if (!comparison.pair.every((id, index) => round.candidates.some(candidate => candidate.id === id && candidate.versionHash === comparison.versions[index]))) return { ok: false, reason: '逐对比较未绑定本代候选版本' }
      for (const citation of comparison.citations) if (!citation.owners.length || !citation.owners.every(id => round.candidates.some(candidate => candidate.id === id && candidate.output.includes(citation.quote)))) return { ok: false, reason: '逐对引用未完整匹配来源候选' }
    }
  }
  if (run.status === 'decided') {
    if (!run.adoptedWinner || run.history.some(round => !round.comparisonComplete)) return { ok: false, reason: '可采用场次缺少胜者或完整比较' }
    const evidence = run.gateReports.filter(report => report?.runId === run.runId && report?.candidateId === run.adoptedWinner.id && report?.candidateHash === run.adoptedWinner.versionHash && report?.contractHash === run.contractHash).at(-1)
    if (!assessBoundGateReport({ contract: run.contract, candidate: run.adoptedWinner, runId: run.runId, report: evidence }).open) return { ok: false, reason: '可采用场次缺少有效候选绑定证据' }
  }
  return { ok: true, run }
}
