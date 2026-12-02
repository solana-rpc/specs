# getTokenLargestAccounts

Returns the 20 token accounts with the largest balance for one SPL Token or Token-2022 mint.

## Parameters

The first parameter is the mint pubkey. The optional configuration selects commitment. Commitment defaults to `finalized`.

## Result

The result is an `RpcResponse` containing at most 20 entries ordered by descending token amount. Each entry contains the token-account address and the same exact and display amount fields as `getTokenAccountBalance`.

## Errors

An invalid pubkey, missing mint, non-token mint, or malformed mint account returns `InvalidParams` (-32602).

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3526-L3537) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L2117-L2171).
- [**Cloudbreak**](../../implementations/cloudbreak.md) serves this method only when the token-largest-accounts feature is enabled on both the indexer and the API, and only for mints the indexer tracks, from a maintained top-20 record. There is no live SQL fallback: an untracked mint returns -32010 naming the mint, and a disabled method returns `MethodNotFound` (-32601). It rejects `processed` with -32602 or serves confirmed state when configured to downgrade. Ordering between holders with an identical amount has not been verified against Agave.
