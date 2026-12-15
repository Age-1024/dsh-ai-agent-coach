#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { integrityDiagnostic } from '../lib/contract-integrity.js'

const file = process.argv[2]
if (file === '--protocol') {
  const { CONTRACT_INTEGRITY_PROTOCOL } = await import('../lib/contract-integrity.js')
  console.log(JSON.stringify(CONTRACT_INTEGRITY_PROTOCOL, null, 2))
  process.exit(0)
}
if (!file) {
  console.error('Usage: node scripts/contract-integrity-cli.mjs <contract.json>')
  process.exitCode = 2
} else {
  let contract
  try { contract = JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
    console.error(`Cannot read contract JSON: ${error.message}`)
    process.exitCode = 2
  }
  if (contract) {
    const diagnostic = integrityDiagnostic(contract)
    console.log(JSON.stringify(diagnostic, null, 2))
    if (!diagnostic.ok) process.exitCode = 1
  }
}
