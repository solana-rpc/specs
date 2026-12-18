---
number: 0067
title: Transaction lookup keys for v2
authors: [sam0x17]
status: draft
created: 2026-12-18
reference-implementations: [https://github.com/anza-xyz/agave-block-production/pull/131]
---

# Transaction lookup keys for v2

## Summary

Keep the base58 strings that clients already pass between RPC methods.
For legacy, v0 and v1 transactions, keep using the first signature.
For v2, return the base58 encoding of the transaction ID followed by 32
bytes of `0xff`. Accept that key or the hex ID on lookup. Providers can
serve every version with one lookup key per transaction.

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

[TransactionId](../schemas/TransactionId.yaml) is the 32-byte message hash
defined in [sRFC discussion #19](https://github.com/solana-foundation/SRFCs/discussions/19).
Its canonical text form is 64 lowercase hex characters in digest order,
without a prefix. The ID exists for every transaction version.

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

The transaction version determines which lookups a server MUST support.
The same rules apply to transactions before and after v2 activation,
within each method's commitment, retention and version limits.

- For **legacy, v0 and v1**, servers MUST support lookup by first
  signature and MAY also support lookup by ID.
- For **v2**, servers MUST support lookup by ID. The hex ID and the
  padded base58 key MUST resolve to the same transaction in recent
  and archived history, subject to the decoding rule below.

Servers MUST accept the returned lookup key unchanged for `getTransaction`,
`getSignatureStatuses`, both `getSignaturesForAddress` cursors and
`signatureSubscribe`. This includes keys from `logsNotification`.
The rules require no secondary ID index or backfill for legacy through v1.

### Decoding [lookup inputs](../schemas/TransactionLookupInput.yaml)

1. If the input decodes as base58 to exactly 64 bytes, use those bytes.
2. Otherwise, if it is a 64-character lowercase hex ID, decode the ID.
   A server using 64-byte keys can append 32 bytes of `0xff` to find a
   v2 transaction. Servers MAY also accept uppercase hex.
3. Reject any other input with `InvalidParams` (-32602).

The order preserves existing keys. For example, 64 consecutive `1`
characters decode to 64 zero bytes in base58 and 32 bytes of `0x11` in
hex. To look up that v2 ID, send its padded base58 key. An unknown key
keeps the method's usual result. Servers MUST NOT retry an unknown key
under a different encoding.

### Example

These values come from the v2 [test vector](https://github.com/solana-foundation/SRFCs/discussions/19).

```text
TransactionId         d5fbdabcd1c7d623af43ddc21cf404e3e3ea62459c2520de5448ae318e5dac9f
TransactionLookupKey  5H8wPRzMihJgA75nrxRTgQrSXLYvRQF2uKCTAaF3rqSCLHyhULyskN3PQ2BRxzUdWYxvHv7TMdHBXvdBhGTjpDUz
```

The `mixedVersions` example in [getBlock](../methods/http/getBlock.yaml)
shows this key next to a legacy signature. The
[`mixed-history` example](../methods/http/getSignatureStatuses.yaml)
looks up both transactions from that block. On a server with one key per
transaction, the legacy signature and v2 ID return statuses. The legacy
ID returns `null` even with `searchTransactionHistory` enabled.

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

A `transactionId` identifies a message across providers. Clients can
rely on lookup by that field alone only for v2. A future
`transactionDetails: "ids"` response intended for lookups should also
include the first signature for legacy, v0 and v1 transactions.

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

The prototype [tries hex first](https://github.com/anza-xyz/agave-block-production/blob/4a6dd2f873daba301e5e67733742a0cde7295a42/rpc/src/rpc.rs#L2206-L2213)
where the two forms overlap. Its outputs also differ. Edgenet returned the padded key in `getBlock`
with `transactionDetails: "signatures"` and the hex ID in
`getSignaturesForAddress` for the same transaction. The
[submission path](https://github.com/anza-xyz/agave-block-production/blob/4a6dd2f873daba301e5e67733742a0cde7295a42/rpc/src/rpc.rs#L2335)
also returns hex. This proposal keeps the base58 form in all three places.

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
