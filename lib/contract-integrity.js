import { createHash } from 'node:crypto'

// Public contract-integrity protocol. Keep this module dependency-free so an
// external reviewer can vendor the exact algorithm without loading the plugin.
export function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function contractHash(contract) {
  const copy = { ...contract }
  delete copy.integrity
  return createHash('sha256').update(stableJson(copy)).digest('hex')
}

export function verifyContractIntegrity(contract) {
  const expected = contract?.integrity?.hash
  if (contract?.integrity?.algorithm !== 'sha256' || typeof expected !== 'string') {
    return { ok: false, reason: 'contract integrity sha256 hash is required', expected: null, actual: null }
  }
  const actual = contractHash(contract)
  return actual === expected
    ? { ok: true, expected, actual }
    : { ok: false, reason: 'contract integrity hash mismatch', expected, actual }
}

export const CONTRACT_INTEGRITY_PROTOCOL = Object.freeze({
  schema: 'dsh-ai-agent-coach/contract-integrity/v1',
  algorithm: 'sha256',
  canonicalization: 'stable-json-v1',
  rules: [
    'Remove the top-level integrity field before hashing.',
    'Sort object keys lexicographically at every depth.',
    'Preserve array order.',
    'Encode primitives with JSON.stringify.',
    'Hash the resulting UTF-8 string with SHA-256 and lowercase hex output.',
  ],
})

export function integrityDiagnostic(contract) {
  const result = verifyContractIntegrity(contract)
  return { protocol: CONTRACT_INTEGRITY_PROTOCOL, ...result }
}
