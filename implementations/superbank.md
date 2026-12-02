# Superbank

[Superbank](https://github.com/solana-rpc/superbank) is a Solana ledger-history store and JSON-RPC server backed by ClickHouse. It serves standard Solana RPC methods from indexed history and can use optional memory and disk caches for recent data.

This page records compatibility at the reviewed Superbank revision [`0a77db6`](https://github.com/solana-rpc/superbank/tree/0a77db6fb01191c771994b71e1d7b6ed8500aeca). `Full` means Superbank supports the standard request and response contract. Stricter validation and additive extensions do not reduce that rating when standard requests remain compatible. `Partial` identifies a wire-visible or semantic difference that a client can observe.

The rows for `getSignatureStatuses`, `getTransaction`, `getBlocks`, `getBlocksWithLimit`, `getInflationReward`, `getEpochSchedule`, and `getAgGenesisCert` were updated from source at [`42c7175`](https://github.com/solana-rpc/superbank/tree/42c71758a7bee6a9570d05d99fb91e14e785a650). That revision adds Agave 4.4 request-context handling ([superbank#121](https://github.com/solana-rpc/superbank/pull/121)), Agave 4.5 reward and block-range behavior ([superbank#141](https://github.com/solana-rpc/superbank/pull/141)), a genesis-derived epoch schedule ([superbank#84](https://github.com/solana-rpc/superbank/pull/84)), and `getAgGenesisCert`. The other rows still describe `0a77db6`.

## Supported methods

- `getSignaturesForAddress`
- `getSignatureStatuses`
- `getTransaction`
- `getBlock`
- `getBlockHeight`
- `getSlot`
- `getTransactionCount`
- `getLatestBlockhash`
- `isBlockhashValid`
- `getBlockTime`
- `getBlocks`
- `getBlocksWithLimit`
- `getHealth`
- `getFirstAvailableBlock`
- `minimumLedgerSlot`
- `getInflationReward`
- `getEpochSchedule`
- `getAgGenesisCert` (requires a trusted certificate source)
- `getTransactionsForAddress` (Superbank extension)

## Compatibility

The specs status shown below is the status in this repository at the reviewed revision. A pending status means that a method page does not exist yet.

| Method | Superbank implementation | Compatibility notes |
|---|---|---|
| [`getSignaturesForAddress`](../methods/http/getSignaturesForAddress.md) | Full (spec says full) | Standard calls are compatible. Superbank intentionally rejects deprecated commitment aliases, clamps an excessive limit, and supports optional `beforeSlot` and `untilSlot` cursors ([RFC PR #13](https://github.com/solana-rpc/specs/pull/13)). An enabled head cache also supports `processed`. These changes are stricter validation or additive behavior. |
| [`getSignatureStatuses`](../methods/http/getSignatureStatuses.md) | Partial (spec says partial) | Recent-status and optional historical lookup are supported. `commitment` (default `processed`) selects the head-cache lookup and response context, and `minContextSlot` returns `-32016` with `data.contextSlot`. Without the head cache, the response context reflects finalized storage rather than Agave's processed bank. A malformed signature produces a `null` entry instead of rejecting the request, and an empty signature array is rejected where Agave returns an empty result. |
| [`getTransaction`](../methods/http/getTransaction.md) | Full (spec says partial) | Standard calls are compatible. Superbank intentionally rejects unknown config fields, adds an optional `slot` lookup hint ([RFC PR #12](https://github.com/solana-rpc/specs/pull/12)), and adds detail to some errors. `minContextSlot` is enforced with `-32016` and `data.contextSlot`; it is a freshness check on the server, not a lower bound on the transaction's slot. An enabled head cache can serve `processed`. The all-ones signature rejection remains an open edge-case review. |
| [`getBlock`](../methods/http/getBlock.md) | Full (spec says partial) | Standard calls are compatible. `processed` is invalid for this method in both Agave and Superbank. Superbank intentionally rejects unknown config fields and can expose additive transaction-v1 and reward fields. The current method prose incorrectly says that the head cache enables `processed` for `getBlock`. |
| [`getBlockHeight`](../methods/http/getBlockHeight.md) | Full (spec says partial) | Standard calls are compatible. The optional head cache enables `processed`; confirmed and finalized calls fall back to indexed storage. The storage tier is an implementation detail. |
| [`getSlot`](../methods/http/getSlot.md) | Full (spec says partial) | Standard calls are compatible. The optional head cache enables `processed`; other commitments use an eligible cached or stored slot. The data source is an implementation detail. |
| [`getTransactionCount`](../methods/http/getTransactionCount.md) | Full ([spec PR #3](https://github.com/solana-rpc/specs/pull/3) says partial) | The standard commitment and `minContextSlot` contract is supported. `processed` requires the optional head cache. The proposed method page treats strict unknown-field rejection as partial; this profile treats it as intentional validation of non-standard input. |
| [`getLatestBlockhash`](../methods/http/getLatestBlockhash.md) | Full (spec says partial) | Standard calls are compatible. The optional head cache enables `processed` and can supply the newest blockhash before indexed storage. The data source is an implementation detail. |
| [`isBlockhashValid`](../methods/http/isBlockhashValid.md) | Full ([spec PR #4](https://github.com/solana-rpc/specs/pull/4) says partial) | The standard blockhash validity response and commitment config are supported against Superbank's indexed or cached chain state. The proposed method page treats the indexed recent-block window as partial; this profile treats the storage source as an implementation detail. |
| [`getBlockTime`](../methods/http/getBlockTime.md) | Partial ([spec PR #7](https://github.com/solana-rpc/specs/pull/7)) | Stored block times are returned in the standard shape. A missing or skipped slot returns `LongTermStorageSlotSkipped` instead of the standard `null` result. |
| [`getBlocks`](../methods/http/getBlocks.md) | Full | Inclusive slot-range lookup and commitment selection are supported. `minContextSlot` returns `-32016` with `data.contextSlot`, checked before the range is read. The optional head cache can enable `processed`. |
| [`getBlocksWithLimit`](../methods/http/getBlocksWithLimit.md) | Partial | Start-slot and limit lookup plus commitment selection are supported. `minContextSlot` returns `-32016` with `data.contextSlot`. Agave skips that check at `confirmed` when it serves the range from long-term storage; Superbank always checks, so a lagging node can reject a request Agave would answer. The optional head cache can enable `processed`. |
| [`getHealth`](../methods/http/getHealth.md) | Partial (spec says partial) | This is a service-local health check. Superbank reports healthy when it can resolve a latest finalized stored slot. It does not implement Agave's validator-local cluster-tip distance, and unhealthy responses always set `numSlotsBehind` to `null`. Agave parity is not intended for this internal method. |
| [`getFirstAvailableBlock`](../methods/http/getFirstAvailableBlock.md) | Partial ([spec PR #5](https://github.com/solana-rpc/specs/pull/5)) | Superbank reports the first retained block in indexed storage. It returns `null` when storage is empty, which differs from the standard numeric result contract. |
| [`minimumLedgerSlot`](../methods/http/minimumLedgerSlot.md) | Partial ([spec PR #9](https://github.com/solana-rpc/specs/pull/9)) | Superbank reports the lowest slot retained in ClickHouse. This is a practical retention-floor approximation, not validator blockstore metadata. |
| [`getInflationReward`](../methods/http/getInflationReward.md) | Partial ([spec PR #10](https://github.com/solana-rpc/specs/pull/10)) | Standard reward objects are supported. Availability follows partition ingestion: Superbank can serve an address as soon as its partition lands and returns explicit errors while the boundary or required partition is unavailable. Following Agave 4.5, `amount` sums every `Staking`, `DeactivatedStake`, and `BlockRevenueSharing` entry for the address, and `blockRewardAmount` is always present. Because Superbank has no bank, `blockRewardAmount` stays `null` until the operator sets `BLOCK_REVENUE_SHARING_ACTIVATION_SLOT`. |
| [`getEpochSchedule`](../methods/http/getEpochSchedule.md) | Full, conditional | The schedule is read from the genesis configured with `GENESIS_PATH`. Without it, the handler falls back to the production no-warmup schedule, which is correct for mainnet and devnet but not for a cluster with a different schedule. |
| `getAgGenesisCert` | Full, conditional ([spec PR #42](https://github.com/solana-rpc/specs/pull/42)) | Superbank does not derive the certificate. It fetches it from an explicitly trusted, same-cluster Agave 4.3+ RPC endpoint configured with `AG_GENESIS_CERT_RPC_URL`, and caches it. A pre-activation `null` is returned only when that source reports it; a missing, unsupported, malformed, or unavailable source returns `-32019` with `Alpenglow genesis certificate source unavailable`, never an inferred `null`. Parameters are rejected with `-32602`. |
| [`getTransactionsForAddress`](../methods/http/getTransactionsForAddress.md) | Extension ([standardization PR #14](https://github.com/solana-rpc/specs/pull/14)) | This is a shipped Superbank method with pagination, sort order, transaction detail selection, and additional filters. Proposal 0013 starts the repository's RFC process; it remains an extension unless that proposal is accepted. |

## Cross-cutting behavior

Superbank supports JSON-RPC batches with configured size and concurrency limits. Requests without an `id` receive a response with `id: null`; this is compatibility behavior and not strict JSON-RPC notification handling.

`processed` is rejected by default. Builds with the optional gRPC head cache can enable it for `getSignaturesForAddress`, `getSignatureStatuses`, `getTransaction`, `getTransactionsForAddress`, `getBlockHeight`, `getSlot`, `getTransactionCount`, `getLatestBlockhash`, `isBlockhashValid`, `getBlocks`, and `getBlocksWithLimit`. `getBlock` does not support `processed`.
