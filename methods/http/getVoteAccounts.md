# getVoteAccounts

Returns validator vote accounts divided into current and delinquent sets.

## Parameters

The optional configuration selects commitment, filters to one vote-account pubkey, controls whether unstaked delinquent accounts are retained, and changes the delinquent slot distance. The default delinquent distance is 128 slots.

## Result

The result contains `current` and `delinquent` arrays. Each entry reports the vote and node pubkeys, active stake, commission, current-epoch membership, up to five recent epoch-credit tuples, last voted slot, and root slot. `inflationRewardsCommissionBps` is optional for compatibility with nodes that predate basis-point commission reporting.

Each epoch-credit tuple is `[epoch, credits, previousCredits]`. A vote account is delinquent when its last vote is at least the configured distance behind the reference slot. Unstaked delinquent accounts are omitted unless requested.

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3011-L3018) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L1160-L1251).
- [**Cloudbreak**](../../implementations/cloudbreak.md) requires both Vote and Stake programs in its index and the vote-accounts feature. It returns `MethodNotFound` (-32601) when the method is disabled or the index scope is wrong, and `NodeUnhealthy` (-32005) while the first stake snapshot is not ready. It honors `commitment` for both the account rows and the delinquency distance. A bad `votePubkey` returns Agave's error text. Native `processed` is unsupported; deployments reject it with -32602 or serve confirmed state according to policy.
