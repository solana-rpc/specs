# getTransaction

Returns a confirmed transaction and its status metadata. The
[`signature` parameter](../../schemas/TransactionLookupInput.yaml)
accepts the `signature` from `getSignaturesForAddress` unchanged.
For v2, the padded base58 index key and the hex transaction ID
return the same transaction with its original signatures.

For legacy, v0 and v1, the first signature works at every slot. Servers
MUST also resolve the hex ID if the transaction landed at or after the
[ID lookup activation slot](../../proposals/0067-transaction-lookup-keys.md#lookup-scope).
For earlier transactions a provider may return `null` for the ID even
when it can return the transaction by signature.

The transaction body is `EncodedTransaction` in the form selected by
`encoding`, and `meta` is the same `UiTransactionStatusMeta` as in `getBlock`.

## Not found is `null`, never an error

For a well-formed key, the node returns `null` if it cannot find the
transaction or the transaction has yet to reach the requested commitment.
This can happen before confirmation or after the transaction leaves the
node's history. Clients MUST NOT treat `null` as a protocol failure.

The one "no history" case that *is* an error is a node running without
transaction history enabled at all: that fails every call with
`TransactionHistoryNotAvailable` (-32011).

## Commitment

Only `confirmed` and `finalized` are accepted; `processed` is rejected with
`InvalidParams` (-32602), message "Method does not support commitment below
`confirmed`". The default is `finalized`. Under `confirmed`, a transaction in
an unrooted but confirmed slot is returned and its `blockTime` may be filled
in from the live bank; under `finalized`, only rooted transactions are
returned.

## Result members

- `slot` — the slot containing the transaction.
- `transaction` — the transaction body, encoded per `encoding` (`json`
  default, `jsonParsed`, `base58`, `base64`, or the deprecated bare-base58
  `binary`). The `accounts` form never appears here; it exists only for
  `getBlock`.
- `meta` — status metadata, or `null` for very old transactions stored without
  it. Members are variously nulled or omitted when unavailable — see the
  `UiTransactionStatusMeta` schema. Unlike `getBlock`, rewards are never
  suppressed here: there is no `rewards` config flag.
- `version` — present only when `maxSupportedTransactionVersion` was set.
- `blockTime` — always serialized, `null` when the node cannot determine it.
- `transactionIndex` — the transaction's position within its block; omitted by
  nodes and storage backends that do not record it.

## Instruction data encoding

For `json` (the default) and `jsonParsed`, `instructionDataEncoding` controls
`data` in both `transaction.message.instructions` and
`meta.innerInstructions[].instructions`. This applies to compiled and
partially decoded instructions, including those read from long-term storage.

- If the client omits the option or selects `"base58"`, the server MUST
  return `data` as a bare base58 string.
- For `"base64"`, the server MUST return `[data, "base64"]` with standard
  padded base64. Empty instruction data becomes `["", "base64"]`.
- The server MUST reject any other value with `InvalidParams` (-32602).

Fully parsed instructions are unchanged. The server MUST ignore a valid
option for `binary`, `base58` and `base64` transaction encodings, including
their inner instructions.

## Transaction version gating

Identical to `getBlock`. `maxSupportedTransactionVersion` is the highest
version the caller can decode; a transaction above it fails the request with
`UnsupportedTransactionVersion` (-32015). Omitting the parameter means only
legacy transactions are acceptable — a v0 transaction then errors rather than
returning — and also suppresses `version` in the response.

## Config-object compatibility

As with `getBlock`, the second parameter may be a bare encoding string instead
of an object; the reference implementation accepts it for backwards
compatibility, and new clients MUST send the object form. Unknown members of
the config object are ignored by the reference implementation.

## Implementation notes

- [**Agave**](../../implementations/agave.md): the pinned revision ignores `instructionDataEncoding` and returns base58 strings. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L4279-L4291).
- [**Superbank**](../../implementations/superbank.md):
  - Accepts only `encoding`, `commitment`, `maxSupportedTransactionVersion`,
    plus a vendor `slot` hint that is **not** part of this spec; any other
    config member is rejected with -32602, where Agave would ignore it.
  - Rejects the all-ones signature
    (`1111111111111111111111111111111111111111111111111111111111111111`) as an
    invalid signature rather than looking it up.
  - Rejects `processed` with -32602 (and a `requestedCommitment` member in
    the error `data`, which Agave does not send). Builds compiled with the
    `grpc-head-cache` feature and running with the head cache enabled accept
    `processed` as a vendor extension beyond this spec.
  - Supports transaction v1 (SIMD-0385) when the request sends
    `maxSupportedTransactionVersion: 1`; JSON encodings then report
    `version: 1` and expose `message.transactionConfig`.
