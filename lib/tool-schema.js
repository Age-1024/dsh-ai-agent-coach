// Model-facing Tools require JSON Schema, not the old per-field descriptor map.
// Keep normalization at the registration boundary so existing handlers stay intact.
export function normalizeToolParameters(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Tool parameters must be an object')
  if (typeof input.type === 'string' || Array.isArray(input.type) || input.$schema || input.properties || input.anyOf || input.oneOf) return structuredClone(input)
  const properties = {}
  const required = []
  for (const [key, value] of Object.entries(input)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`Invalid parameter definition: ${key}`)
    const definition = structuredClone(value)
    if (definition.required === true) required.push(key)
    if (typeof definition.required === 'boolean') delete definition.required
    properties[key] = definition
  }
  return { type: 'object', properties, additionalProperties: false, ...(required.length ? { required } : {}) }
}
export function withJSONSchema(definition) {
  return { ...definition, parameters: normalizeToolParameters(definition.parameters) }
}
