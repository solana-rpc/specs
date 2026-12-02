# getTokenSupply

Returns the current supply for one SPL Token or Token-2022 mint.

## Parameters

The first parameter is the mint pubkey. The optional configuration selects commitment. Commitment defaults to `finalized`.

## Result

The result is an `RpcResponse` containing `amount` as an exact base-10 integer string, the mint's `decimals`, nullable `uiAmount` as a JSON number, and `uiAmountString` as the exact display string. Clients should use `amount` for integer arithmetic and `uiAmountString` for display.

## Errors

An invalid pubkey, missing mint, non-token mint, or malformed mint account returns `InvalidParams` (-32602).

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3403-L3412) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L2078-L2115).
- [**Cloudbreak**](../../implementations/cloudbreak.md) supports SPL Token and Token-2022. The optional `processed-accounts` module serves native `processed`; other deployments reject it with -32602 or serve confirmed state according to policy. Mint errors match Agave, including `Invalid param: not a Token mint` for a system-owned account. A mint outside the configured index scope returns -32010.
