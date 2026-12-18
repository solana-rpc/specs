import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { compileWithComponents } from '../src/examples.js'
import { loadSpec } from '../src/loader.js'

const { methods, schemas } = loadSpec(fileURLToPath(new URL('../..', import.meta.url)))
const method = (name: string) => methods.find(m => m.name === name)!.yaml
const block = method('getBlock').examples.find((e: { name: string }) => e.name === 'mixedVersions')
const [legacy, v2] = block.result.value.signatures
const txid = 'd5fbdabcd1c7d623af43ddc21cf404e3e3ea62459c2520de5448ae318e5dac9f'
const input = { $ref: '#/components/schemas/TransactionLookupInput' }
const lookup = { $ref: '#/components/schemas/TransactionLookupKey' }

it('keeps transaction lookup keys separate from signatures on the transaction', () => {
  const history = method('getSignaturesForAddress')
  const cursors = history.params[1].schema.properties
  const logs = method('logsSubscribe').notification.schema.properties.result.properties.value
  expect(schemas.UiConfirmedBlock.properties.signatures.items).toEqual(lookup)
  expect(history.result.schema.items.properties.signature).toEqual(lookup)
  expect(cursors.before.allOf).toContainEqual(input)
  expect(cursors.until.allOf).toContainEqual(input)
  expect(method('getTransaction').params[0].schema).toEqual(input)
  expect(method('getSignatureStatuses').params[0].schema.items).toEqual(input)
  expect(method('requestAirdrop').result.schema).toEqual(lookup)
  expect(method('signatureSubscribe').params[0].schema).toEqual(input)
  expect(logs.properties.signature).toEqual(lookup)

  for (const body of [schemas.UiTransaction, schemas.UiAccountsList]) {
    expect(body.properties.signatures.items).toEqual({ $ref: '#/components/schemas/Signature' })
  }
})

function expectIndexKey(id: string, key: string) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  expect(key).not.toMatch(/^1/)
  let value = 0n
  for (const c of key) value = value * 58n + BigInt(alphabet.indexOf(c))
  expect(value.toString(16)).toBe(id + 'ff'.repeat(32))
}

it('encodes the v2 vector as the raw ID followed by 32 bytes of 0xff', () => {
  expectIndexKey(txid, v2)
})

it('keeps both Edgenet inputs in the status response while returning only base58 keys', () => {
  const example = method('getSignatureStatuses').examples.find((e: { name: string }) => e.name === 'v2-aliases')
  const [id, key] = example.params[0].value
  expectIndexKey(id, key)
  const statuses = example.result.value.value
  expect(statuses).toHaveLength(2)
  expect(statuses[0]).toEqual(statuses[1])
  const output = compileWithComponents(schemas.TransactionLookupKey, schemas)
  expect(output(key)).toBe(true)
  expect(output(id)).toBe(false)
})

it('can serve a mixed block without indexing the legacy message hash', () => {
  const example = method('getSignatureStatuses').examples.find((e: { name: string }) => e.name === 'mixed-history')
  const [signature, legacyId, v2Id] = example.params[0].value
  expect(signature).toBe(legacy)
  expect(legacyId).toBe('5b3abb191cdb9c25602761b4f3f4b9c021f8bfd6bb52167c87cb236ebe9e7233')
  expectIndexKey(v2Id, v2)
  expect(example.params[1].value.searchTransactionHistory).toBe(true)
  const slot = block.params[0].value
  const [bySignature, byLegacyId, byV2Id] = example.result.value.value
  expect(bySignature.slot).toBe(slot)
  expect(byLegacyId).toBeNull()
  expect(byV2Id.slot).toBe(slot)
})

it('accepts mixed block keys in status requests and history cursors', () => {
  const statuses = compileWithComponents(method('getSignatureStatuses').params[0].schema, schemas)
  const cursors = compileWithComponents(method('getSignaturesForAddress').params[1].schema, schemas)
  expect(statuses([legacy, v2, legacy])).toBe(true)
  expect(cursors({ before: v2, until: legacy })).toBe(true)
  expect(statuses([legacy, txid, v2])).toBe(true)
  expect(cursors({ before: txid, until: v2 })).toBe(true)
  expect(statuses([legacy, '0'.repeat(63)])).toBe(false)
  expect(cursors({ before: '1'.repeat(89) })).toBe(false)
})

it('accepts the existing all-zero base58 key even though it also matches hex syntax', () => {
  const validate = compileWithComponents(schemas.TransactionLookupInput, schemas)
  expect(validate('1'.repeat(64))).toBe(true)
})

it('uses unprefixed lowercase hex for a direct transaction ID', () => {
  const id = compileWithComponents(schemas.TransactionId, schemas)
  expect(id(txid)).toBe(true)
  for (const other of [txid.toUpperCase(), '0x' + txid, txid.slice(2), txid + 'ff', 'g'.repeat(64)]) {
    expect(id(other)).toBe(false)
  }
})
