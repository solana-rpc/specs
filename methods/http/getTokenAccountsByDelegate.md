# getTokenAccountsByDelegate

Returns token accounts whose approved delegate matches the supplied address.

## Parameters

The first parameter is the delegate pubkey. The second parameter selects either one mint or one token program. The optional third parameter controls commitment, account encoding, data slicing, and `minContextSlot`.

The `programId` filter accepts the SPL Token program or Token-2022. Any other program is invalid. The `mint` filter derives the token program from the mint account.

## Result

The result is an `RpcResponse` whose value is an array of keyed token accounts. Every returned token account has the supplied delegate in its initialized delegate field and matches the requested mint or token program.

The reference implementation uses the same account encoding and fallback rules as `getTokenAccountsByOwner`. An owner program without a parser falls back to the binary tuple when `jsonParsed` is requested.

## Errors

Invalid pubkeys, filter shapes, token programs, and encodings return `InvalidParams` (-32602). A node that excludes the requested secondary-index key returns `KeyExcludedFromSecondaryIndex` (-32010). A scan failure returns `ScanError` (-32012). A lagging node returns `MinContextSlotNotReached` (-32016).

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3557-L3569) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L2227-L2297).
- [**Cloudbreak**](../../implementations/cloudbreak.md) supports SPL Token and Token-2022 through the handler it shares with `getTokenAccountsByOwner`. It enforces `minContextSlot`, returns pubkeys in ascending order on every query and encoding path, and shares that method's mint validation. Native `processed` is intentionally unsupported; deployments reject it with -32602 or serve confirmed state according to policy. No Agave reference node indexes token delegates, so values were cross-checked against Cloudbreak's own `getProgramAccounts` delegate query.
