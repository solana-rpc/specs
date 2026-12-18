# getSignaturesForAddress

Returns [transaction lookup keys](../../schemas/TransactionLookupKey.yaml) and status
summaries for confirmed transactions that include `address` in their account
keys, including addresses loaded from lookup tables, **newest first**.
Use the returned `signature` value directly in `getTransaction` to fetch
the transaction.

## Ordering and pagination

Results are ordered by descending slot, and within a slot by descending
position in the block. The cursor pair walks backwards in time:

- `before` selects transactions strictly older than the one identified by
  this key. If omitted, the page starts with the newest transaction the
  node can serve at the requested commitment.
- `until` stops the search at the specified transaction and excludes it.
  The search may hit `limit` first.
- `limit` — at most this many entries; default and maximum 1000. Values of `0`
  or above 1000 are `InvalidParams` (-32602), message
  `Invalid limit; max 1000`.

To page through history, take the `signature` of the last (oldest) entry of a
page and pass it as `before` on the next call. A short page — fewer than
`limit` entries — means the node has no more matching transactions in range,
not necessarily that the account has no older history: it may simply be beyond
this node's retention.

Both [cursors](../../schemas/TransactionLookupInput.yaml) accept the
returned base58 key. They MUST also accept a hex ID for v2 at any slot
and for legacy through v1 starting at the
[activation slot](../../proposals/0067-transaction-lookup-keys.md#lookup-scope).
Use the cursor transaction's slot, even when the page crosses that boundary.
Both inputs select the same position across storage backends. Each
transaction appears once and its `signature` field always uses base58.

If the node cannot find a `before` or `until` key, it returns
`FilterTransactionNotFound` (-32020) with the message
`Transaction {signature} not found`. This makes cursors from a
different node, or from a range this node has pruned, a hard error rather than
an empty page.

## Commitment and `minContextSlot`

Only `confirmed` and `finalized` are accepted; `processed` is rejected with
`InvalidParams` (-32602), message "Method does not support commitment below
`confirmed`". The default is `finalized`.

`minContextSlot` is enforced against the node's highest super-majority root
and, when it has not been reached, returns `MinContextSlotNotReached` (-32016)
with the node's `contextSlot` in the error `data`. Under `commitment:
confirmed` the bound is applied to the confirmed bank instead.

## Result entries

Each entry carries:

- `signature` holds the first signature through v1 or the padded index key for v2.
- `slot` — the slot that produced the transaction.
- `err` — `null` on success, otherwise the `TransactionError`. A failed
  transaction still appears in the list; it was committed and paid a fee.
- `memo` — SPL Memo content for the transaction, rendered as
  `[byteLength] content` and joined with `; ` when a transaction carries
  several memo instructions. `null` when there was no memo.
- `blockTime` — Unix timestamp in seconds, or `null`.
- `confirmationStatus` — `finalized` for entries at or below the node's
  highest super-majority root, `confirmed` above it.
- `transactionIndex` — position within the block, omitted by nodes and storage
  backends that do not record it.

## Long-term storage

A node with Bigtable configured transparently continues the search into
long-term storage when the local blockstore cannot fill the page. Failures
talking to that storage surface as `LongTermStorageUnreachable` (-32019). A
node with transaction history disabled entirely fails every call with
`TransactionHistoryNotAvailable` (-32011).

## Implementation notes

- [**Agave**](../../implementations/agave.md): baseline implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L4293-L4325).
- [**Superbank**](../../implementations/superbank.md): served from ClickHouse.
  - Parses `commitment` as a raw lowercased string and accepts only
    `confirmed` and `finalized` (plus `processed` as a vendor extension when
    the gRPC head cache is enabled). Agave, by contrast, deserializes the
    Agave `CommitmentConfig` and so also accepts its deprecated aliases.
  - Rejects `limit: 0` with -32602 (matching Agave), but **clamps** a limit
    above the maximum instead of erroring, where Agave rejects it. The default
    and maximum limit are env-tunable; the shipped default is 1000.
  - Offers vendor `beforeSlot` / `untilSlot` slot cursors alongside the
    signature cursors. They are outside this spec.
