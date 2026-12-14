import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { compileWithComponents } from '../src/examples.js'
import { loadSpec } from '../src/loader.js'

const { methods, schemas } = loadSpec(fileURLToPath(new URL('../..', import.meta.url)))
const method = (name: string) => methods.find(m => m.name === name)!.yaml
const compiled = { programIdIndex: 1, accounts: [], stackHeight: 2 }
const partial = { programId: '11111111111111111111111111111111', accounts: [], stackHeight: 2 }

it.each(['getBlock', 'getTransaction'])('%s keeps legacy requests and validates instructionDataEncoding', name => {
  const config = compileWithComponents(method(name).params[1].schema, schemas)
  expect(config('json')).toBe(true)
  expect(config({})).toBe(true)
  for (const instructionDataEncoding of ['base58', 'base64']) {
    expect(config({ instructionDataEncoding })).toBe(true)
  }
  for (const instructionDataEncoding of ['json', 'base64+zstd', null, 64]) {
    expect(config({ instructionDataEncoding })).toBe(false)
  }
})

it('accepts a bare string or exactly two elements tagged base64 for raw data', () => {
  const instruction = compileWithComponents(schemas.UiInstruction, schemas)
  for (const shape of [compiled, partial]) {
    for (const data of ['', '1111', ['', 'base64'], ['1111', 'base64'], ['+/8=', 'base64']]) {
      expect(instruction({ ...shape, data })).toBe(true)
    }
    for (const data of [
      null, [], ['AA=='], ['AA==', 'base64', 0], ['AA==', 'base58'],
      ['__8=', 'base64'], ['AA', 'base64'], [12, 'base64'],
    ]) {
      expect(instruction({ ...shape, data })).toBe(false)
    }
  }
})

it('keeps simulateTransaction inner instruction data in the legacy form', () => {
  const value = method('simulateTransaction').result.schema.properties.value
  const inner = compileWithComponents(value.properties.innerInstructions, schemas)
  for (const shape of [compiled, partial]) {
    const group = (data: unknown) => [{ index: 0, instructions: [{ ...shape, data }] }]
    expect(inner(group('5T'))).toBe(true)
    expect(inner(group(['AQI=', 'base64']))).toBe(false)
  }
})
