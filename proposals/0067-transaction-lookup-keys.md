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
For v2, encode the transaction ID followed by 32 bytes of `0xff`.
New APIs that take a transaction ID directly should use the unpadded ID.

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

Servers MUST use a [TransactionLookupKey](../schemas/TransactionLookupKey.yaml)
in the fields listed below. The transaction version determines the key,
regardless of the signer's algorithm.

| Transaction version | Bytes to encode as one base58 string |
| --- | --- |
| Legacy, v0, v1 | The first signature, unchanged |
| v2 | The 32 raw ID bytes followed by 32 bytes of `0xff` (the index key) |

The following fields use the same key for a given transaction. Clients
can pass it directly from a result to a lookup or cursor, including when
the transaction moves into long-term storage.

| Method | Field |
| --- | --- |
| `getTransaction` | `signature` parameter |
| `getSignatureStatuses` | Each entry in the `signatures` parameter |
| `getSignaturesForAddress` | Each result's `signature` and the `before` and `until` cursors |
| `getBlock` | Top-level `signatures[]` when `transactionDetails` is `signatures` |
| `requestAirdrop` | Result |
| `signatureSubscribe` | `signature` parameter |
| `logsSubscribe` | `params.result.value.signature` in each notification |

Servers MUST decode lookup inputs as base58 and reject malformed strings
or decoded lengths other than 64 bytes with `InvalidParams` (-32602).
The field determines the encoding. For example, 64 consecutive `1`
characters are syntactically valid in both encodings.

To recover a v2 ID from a lookup key, check that **all 32 trailing bytes**
equal `0xff` and take the first 32 bytes. Otherwise use the entire key for
signature lookup. Finding the ID for an older transaction requires its
message or an index. Each method keeps its existing behavior for unknown
keys, commitment, retention and transaction version support.

### Example

These values come from the v2 [test vector](https://github.com/solana-foundation/SRFCs/discussions/19).

```text
TransactionId         d5fbdabcd1c7d623af43ddc21cf404e3e3ea62459c2520de5448ae318e5dac9f
TransactionLookupKey  5H8wPRzMihJgA75nrxRTgQrSXLYvRQF2uKCTAaF3rqSCLHyhULyskN3PQ2BRxzUdWYxvHv7TMdHBXvdBhGTjpDUz
```

The `mixedVersions` example in [getBlock](../methods/http/getBlock.yaml)
shows this key next to a legacy signature.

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
v2 transaction bodies still needs an update. Providers can continue to
serve older transactions by first signature without backfilling IDs.

The [pending sendTransaction spec](https://github.com/solana-rpc/specs/pull/67)
should return the same lookup key so callers can pass it straight to
`getSignatureStatuses`. Submission alone does not establish confirmation.
The proposed [blockSubscribe](https://github.com/solana-rpc/specs/pull/54)
already shares the block schema. The same lookup key would work for
[transaction history](https://github.com/solana-rpc/specs/pull/14)
and [subscription filters](https://github.com/solana-rpc/specs/pull/110)
that identify individual transactions.

New methods should accept and return `TransactionId` directly for every
version. This proposal leaves method names and the retirement schedule
for existing APIs open.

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

The prototype [accepts both inputs](https://github.com/anza-xyz/agave-block-production/blob/4a6dd2f873daba301e5e67733742a0cde7295a42/rpc/src/rpc.rs#L2206-L2213).
Its outputs still differ. Edgenet returned the padded key in `getBlock`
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
