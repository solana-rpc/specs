# getSupply

Returns supply figures calculated from the selected bank.

## Semantics

The optional commitment selects the bank. When excludeNonCirculatingAccountsList is true, the response still calculates nonCirculating but returns an empty nonCirculatingAccounts array. Values are lamports.

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1126-L1153).
- [**Cloudbreak**](../../implementations/cloudbreak.md) serves this method only when the supply feature is enabled on both the indexer and the API, on a full unfiltered index without owner partitioning. Disabled, it returns `MethodNotFound` (-32601). `total` is seeded from the snapshot bank's capitalization and advanced per block; the non-circulating set is Agave's pinned account list plus stake accounts whose lockup is in force or whose withdrawer is a listed authority. The node returns `NodeUnhealthy` (-32005) until that set is computed and while a detected slot gap is being repaired. The method has not yet been conformance-tested against Agave.
