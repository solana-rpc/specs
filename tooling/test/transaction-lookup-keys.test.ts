import { createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { compileWithComponents } from '../src/examples.js'
import { loadSpec } from '../src/loader.js'

const { methods, schemas } = loadSpec(fileURLToPath(new URL('../..', import.meta.url)))
const method = (name: string) => methods.find(m => m.name === name)!.yaml
const block = method('getBlock').examples.find((e: { name: string }) => e.name === 'mixedVersions')
const [legacy, v2] = block.result.value.signatures
type Vector = { message_hex: string, txid: string }
const vectors: {
  legacy: Vector & { first_signature_base58: string }
  v0: Vector
  v1: Vector
  v2: Vector
  edgenet: Vector & { version: string, slot: number }
} = JSON.parse(readFileSync(new URL('./fixtures/transaction-ids.json', import.meta.url), 'utf8'))
const txid = vectors.v2.txid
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

function decodeExampleKey(key: string) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  expect(key).not.toMatch(/^1/)
  let value = 0n
  for (const c of key) value = value * 58n + BigInt(alphabet.indexOf(c))
  return Buffer.from(value.toString(16).padStart(128, '0'), 'hex')
}

function expectIndexKey(id: string, key: string) {
  expect(decodeExampleKey(key).toString('hex')).toBe(id + 'ff'.repeat(32))
}

it('keeps the actual signature verifiable in the signed legacy vector', () => {
  const message = Buffer.from(vectors.legacy.message_hex, 'hex')
  // The fee payer follows the three-byte header and one-byte account count.
  const payer = message.subarray(4, 36)
  const publicKey = createPublicKey({
    format: 'der',
    type: 'spki',
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), payer]),
  })
  expect(verify(null, message, publicKey, decodeExampleKey(legacy))).toBe(true)
  expect(verify(null, message, publicKey, decodeExampleKey(v2))).toBe(false)
})

it('encodes the v2 vector as the raw ID followed by 32 bytes of 0xff', () => {
  expectIndexKey(txid, v2)
})

it('keeps both Edgenet inputs in the status response while returning only base58 keys', () => {
  const example = method('getSignatureStatuses').examples.find((e: { name: string }) => e.name === 'v2-aliases')
  const [id, key] = example.params[0].value
  expect(id).toBe(vectors.edgenet.txid)
  expectIndexKey(id, key)
  const statuses = example.result.value.value
  expect(statuses).toHaveLength(2)
  expect(statuses[0].slot).toBe(vectors.edgenet.slot)
  expect(statuses[0]).toEqual(statuses[1])
  const output = compileWithComponents(schemas.TransactionLookupKey, schemas)
  expect(output(key)).toBe(true)
  expect(output(id)).toBe(false)
})

it('can serve a block before activation without indexing the legacy message hash', () => {
  const example = method('getSignatureStatuses').examples.find((e: { name: string }) => e.name === 'mixed-history')
  const [signature, legacyId, v2Id] = example.params[0].value
  expect(signature).toBe(legacy)
  expect(signature).toBe(vectors.legacy.first_signature_base58)
  expect(legacyId).toBe(vectors.legacy.txid)
  expectIndexKey(v2Id, v2)
  expect(example.params[1].value.searchTransactionHistory).toBe(true)
  const slot = block.params[0].value
  const [bySignature, byLegacyId, byV2Id] = example.result.value.value
  expect(bySignature.slot).toBe(slot)
  expect(byLegacyId).toBeNull()
  expect(byV2Id.slot).toBe(slot)
})

it('resolves both keys for a legacy transaction at the activation slot', () => {
  const examples = method('getSignatureStatuses').examples
  const before = examples.find((e: { name: string }) => e.name === 'mixed-history')
  const at = examples.find((e: { name: string }) => e.name === 'at-activation')
  expect(at.params).toEqual(before.params)
  const [bySignature, byLegacyId, byV2Id] = at.result.value.value
  expect(bySignature.slot).toBe(block.params[0].value)
  expect(byLegacyId).toEqual(bySignature)
  expect(byV2Id).toEqual(before.result.value.value[2])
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

it('rejects a hex-encoded 64-byte signature as a transaction ID', () => {
  const signatureHex = 'ab'.repeat(64)
  const id = compileWithComponents(schemas.TransactionId, schemas)
  const input = compileWithComponents(schemas.TransactionLookupInput, schemas)
  expect(id(signatureHex)).toBe(false)
  expect(input(signatureHex)).toBe(false)
})

it('accepts the message IDs for every version in status queries, cursors and subscriptions', () => {
  const statuses = compileWithComponents(method('getSignatureStatuses').params[0].schema, schemas)
  const cursors = compileWithComponents(method('getSignaturesForAddress').params[1].schema, schemas)
  const subscription = compileWithComponents(method('signatureSubscribe').params[0].schema, schemas)
  const get = compileWithComponents(method('getTransaction').params[0].schema, schemas)
  const id = compileWithComponents(schemas.TransactionId, schemas)
  for (const vector of Object.values(vectors)) {
    expect(id(vector.txid)).toBe(true)
    expect(statuses([legacy, vector.txid])).toBe(true)
    expect(cursors({ before: vector.txid, until: legacy })).toBe(true)
    expect(subscription(vector.txid)).toBe(true)
    expect(get(vector.txid)).toBe(true)
  }
})

it('uses unprefixed lowercase hex for a direct transaction ID', () => {
  const id = compileWithComponents(schemas.TransactionId, schemas)
  expect(id(txid)).toBe(true)
  for (const other of [txid.toUpperCase(), '0x' + txid, txid.slice(2), txid + 'ff', 'g'.repeat(64)]) {
    expect(id(other)).toBe(false)
  }
})
