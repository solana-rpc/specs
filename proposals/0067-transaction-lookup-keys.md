---
number: 0067
title: Transaction IDs and RPC lookup keys
authors: [sam0x17]
status: draft
created: 2026-12-18
reference-implementations: [https://github.com/anza-xyz/agave-block-production/pull/131]
---

# Transaction IDs and RPC lookup keys

## Summary

Use a 32-byte message hash to identify transactions of every version.
Providers can start indexing by ID at an agreed slot on each cluster
without backfilling history. Clients can still use the base58 keys
that existing RPC methods return.

## Motivation

A client can take an entry from `getSignaturesForAddress`, pass its
`signature` to `getTransaction` and use the same string as a pagination
cursor. Many clients decode that string as 64 bytes before they make
another request. Returning a hex ID in that field can make a client drop
a row before it even tries to fetch the transaction.

With [typed signers](https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0759-typed-transaction-signers.md),
the first signature can have a different length. Signing the same message
twice can also produce different signatures. The message ID stays the same.

## Specification

### Transaction ID

For legacy, v0, v1 and v2, [TransactionId](../schemas/TransactionId.yaml)
is the 32-byte output of unkeyed BLAKE3 over the following bytes in order.

1. The literal ASCII bytes `solana-tx-message-v1`, with no length or
   terminator. Use this same prefix for every version.
2. The serialized message as it appears on the wire. Start at the
   legacy message header or the version byte. Stop at the end of the
   message. Exclude the signature array and any length prefix for that
   array. Keep the message header and unresolved address lookup references.

Encode the digest in byte order as 64 lowercase hex characters without
a prefix. For legacy through v1, hex encoding the first signature yields
128 characters. Servers MUST NOT use that string as a transaction ID.

### Changes to the ID

Servers MUST keep computing the same ID for a given message across
validator and SDK upgrades. The [test vectors](../tooling/test/fixtures/transaction-ids.json)
pin the input bytes and expected IDs for each version, including a
[v2 message from Edgenet](https://github.com/solana-foundation/SRFCs/discussions/19#discussioncomment-20519820).
Decode `message_hex` before adding the prefix and hashing.

A different algorithm, prefix or choice of input bytes requires a
separately versioned identifier. Introducing it requires a public
[substantive proposal](../GOVERNANCE.md#substantive-changes) with test
vectors and a migration plan. At least two maintainers representing
different implementations must approve the proposal. Existing IDs
and their lookup guarantees MUST remain valid.

### Responses

For a given transaction, servers MUST return the same base58
[lookup key](../schemas/TransactionLookupKey.yaml) across methods, even
when the request used hex. The transaction version determines the key
regardless of the signer's algorithm.

| Transaction version | Bytes to encode as one base58 string |
| --- | --- |
| Legacy, v0, v1 | The first signature, unchanged |
| v2 | The 32 raw ID bytes followed by 32 bytes of `0xff` (the index key) |

| Method | Field |
| --- | --- |
| `getSignaturesForAddress` | Each result's `signature` |
| `getBlock` | Top-level `signatures[]` when `transactionDetails` is `signatures` |
| `requestAirdrop` | Result |
| `logsSubscribe` | `params.result.value.signature` in each notification |

Only recover a v2 ID from a lookup key after checking that **all 32
trailing bytes** equal `0xff`. The first 32 bytes then hold the ID.
Finding the ID for an older transaction requires its message or an index.

### Lookup scope

Let `A` be the first slot on a cluster for which servers guarantee ID
lookup for every transaction version. Use the slot where the transaction
landed, even if a client submits it before `A` or queries it years later.

| Transaction | Required lookup inputs |
| --- | --- |
| Legacy, v0 or v1 before `A` | First signature |
| Legacy, v0 or v1 at or after `A` | First signature and transaction ID |
| V2 at any slot | Transaction ID, as hex or as the padded base58 key |

Servers MUST support these inputs for `getTransaction`,
`getSignatureStatuses`, both `getSignaturesForAddress` cursors and
`signatureSubscribe`. A transaction that lands at or after
`A` MUST match an active subscription by ID even if the client subscribed
earlier. Keys from `logsNotification` work unchanged.

These rules apply to recent and archived data within each method's
commitment, version and retention limits. Providers MAY also index legacy
through v1 transactions before `A` by ID. No backfill is required.

### Rollout and retirement

This proposal sets no activation slot. Until a
[follow-up proposal](../GOVERNANCE.md#substantive-changes) specifies
`A` for a cluster, ID lookup is optional for legacy through v1.
V2 support has its own schedule and always requires ID lookup.

First-signature lookup remains required for legacy through v1. Ending
that requirement for new transactions needs a separate proposal once
clients can use IDs. That proposal must specify a later slot and how
submission results, cursors and notifications will remain usable across
the boundary. Transactions that land before that later slot MUST keep
their original lookup guarantees for as long as a provider serves them.
For a v0 transaction that lands during the transition, both the first
signature and the ID must still work after that transition ends.

### Decoding [lookup inputs](../schemas/TransactionLookupInput.yaml)

1. If the input decodes as base58 to exactly 64 bytes, use those bytes.
2. Otherwise, if it is a 64-character lowercase hex ID, decode the ID.
   Resolve the ID according to the lookup scope above. Servers MAY
   also accept uppercase hex.
3. Reject any other input with `InvalidParams` (-32602).

The order preserves existing keys. For example, 64 consecutive `1`
characters decode to 64 zero bytes in base58 and 32 bytes of `0x11` in
hex. For these ambiguous inputs the base58 rule takes precedence over
ID lookup at every slot. Use the padded key for v2 or the first
signature through v1. An unknown key keeps the method's usual result.
Servers MUST NOT retry an unknown key under a different encoding.

### Example

These values come from the v2 [test vector](https://github.com/solana-foundation/SRFCs/discussions/19).

```text
TransactionId         d5fbdabcd1c7d623af43ddc21cf404e3e3ea62459c2520de5448ae318e5dac9f
TransactionLookupKey  5H8wPRzMihJgA75nrxRTgQrSXLYvRQF2uKCTAaF3rqSCLHyhULyskN3PQ2BRxzUdWYxvHv7TMdHBXvdBhGTjpDUz
```

The [mixed block](../methods/http/getBlock.yaml) at example slot
500000001 contains a legacy transaction and a v2 transaction.
The [status examples](../methods/http/getSignatureStatuses.yaml)
illustrate the boundary using the same block on two hypothetical
schedules.

- With `A = 500000002`, the legacy signature and the v2 ID resolve.
  The legacy ID can return `null` without a backfill.
- With `A = 500000001`, the legacy signature and its ID MUST return
  identical statuses. The v2 ID still resolves.

These example slot numbers do not set a deployment date.

## Return-type impact

The lookup fields above keep their names and JSON string shape. Generated
clients should distinguish `TransactionLookupKey`, `TransactionId` and
`Signature`. The `signatures` arrays inside transactions still contain
the signatures supplied by the signers. A server MUST NOT put an index
key in those arrays. The format of typed signatures in transaction
bodies is a separate change.

## Compatibility

An older client can pass a v2 key through an existing 64-byte field.
A client that verifies every returned key as a signature or cannot decode
v2 transaction bodies still needs an update.

The [pending sendTransaction spec](https://github.com/solana-rpc/specs/pull/67)
should return the same lookup key so callers can pass it straight to
`getSignatureStatuses`. Submission alone does not establish confirmation.
The proposed [blockSubscribe](https://github.com/solana-rpc/specs/pull/54)
already shares the block schema.

### Future methods

A `transactionId` can identify a transaction even if a provider cannot
look it up by ID. A future `transactionDetails: "ids"` response intended
for lookups should also give clients the first signature for legacy
through v1 transactions that predate `A`.

Future [address history](https://github.com/solana-rpc/specs/pull/14)
and [subscription](https://github.com/solana-rpc/specs/pull/110) filters
should use a separate `transactionId` field for IDs and keep `signature`
for signatures. This proposal adds no new fields or methods.

## Reference implementation

The [SDK](https://github.com/blueshift-gg/solana-sdk/blob/68650ae75301f169e060698457594c9339b1bb4f/transaction/src/txid.rs#L21-L39)
constructs and reads the index key. The Agave prototype
[selects it by version](https://github.com/anza-xyz/agave-block-production/blob/4a6dd2f873daba301e5e67733742a0cde7295a42/transaction-status/src/lib.rs#L446-L453)
and [encodes it in base58 for signatures-only blocks](https://github.com/anza-xyz/agave-block-production/blob/4a6dd2f873daba301e5e67733742a0cde7295a42/transaction-status/src/lib.rs#L354-L361).

For the [v2 transaction at Edgenet slot 6731](https://github.com/solana-foundation/SRFCs/discussions/19#discussioncomment-20513232),
`getTransaction` returned identical transaction bytes for the hex ID and
the padded base58 key. Both inputs also worked for `getSignatureStatuses`
and address history cursors. The first Ed25519 signature returned `null`
in `getTransaction`.

At the time of that test, Edgenet returned the padded key in `getBlock`
with `transactionDetails: "signatures"` and hex in
`getSignaturesForAddress`. The later [prototype encoder](https://github.com/anza-xyz/agave-block-production/blob/6f54b247b0a5ebcf26bf4ed6cc4bca1f69ffb5d7/transaction-status-client-types/src/lib.rs#L251-L259)
uses the first signature in hex for legacy through v1. It does not yet
demonstrate lookup by message ID for those versions. The [prototype parser](https://github.com/anza-xyz/agave-block-production/blob/6f54b247b0a5ebcf26bf4ed6cc4bca1f69ffb5d7/rpc/src/rpc.rs#L2206-L2219)
also tries hex before base58 when the two forms overlap.

The pinned Agave, Superbank and Richat revisions predate v2. Providers
should test mixed-version pages and recent and historical lookups before
advertising v2 support.

## Security considerations

The suffix occupies the scalar half of an Ed25519 signature and exceeds
the [allowed range](https://www.rfc-editor.org/rfc/rfc8032.html#section-5.1.7).
It distinguishes a v2 key from a valid Ed25519 signature in a lookup
field. Anyone can construct such a key. Signature verification MUST check
the actual signature against the signer's public key and message.
Matching a message hash alone proves neither authorization nor inclusion.
