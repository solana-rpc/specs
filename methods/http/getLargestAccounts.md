# getLargestAccounts

Returns the 20 accounts with the greatest lamport balances.

## Parameters

The optional configuration selects commitment and can limit results to circulating or non-circulating accounts. `sortResults` defaults to true. When false, the implementation may return the selected entries without a stable order.

## Result

The result is an `RpcResponse` containing at most 20 objects. Each object has an account address and its lamport balance. Sorted results use descending lamport order.

## Errors

A state scan that fails or exceeds the node's limits returns `ScanError` (-32012).

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3508-L3515) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1071-L1158).
- [**Cloudbreak**](../../implementations/cloudbreak.md) serves this method only when the largest-accounts feature is enabled on both the indexer and the API. Disabled, it returns `MethodNotFound` (-32601); enabled without a populated record, it returns `NodeUnhealthy` (-32005). It rejects `processed` with -32602 or serves confirmed state when configured to downgrade. It accepts but ignores `sortResults`: the maintained record is always ordered by lamports descending, then pubkey descending, which is Agave's sorted order. The `circulating` and `nonCirculating` filters partition the result.
