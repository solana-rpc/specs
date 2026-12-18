# requestAirdrop

Requests a transfer from the node's faucet and returns the submitted
transaction's [transaction lookup key](../../schemas/TransactionLookupKey.yaml).

## Semantics

Agave returns `InvalidRequest` if the RPC node has no faucet. It verifies
`recentBlockhash` when supplied and otherwise selects the confirmed bank's
last blockhash.

The result acknowledges submission. Use the returned key with `getSignatureStatuses` to check confirmation.

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3868-L3922).
