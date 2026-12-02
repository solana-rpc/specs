# getEpochSchedule

Returns the epoch schedule parameters for the cluster. The method takes no parameters and returns a bare object, not an `RpcResponse` context envelope.

The [Solana RPC documentation](https://solana.com/docs/rpc/http/getepochschedule) and [Agave implementation](https://github.com/anza-xyz/agave/blob/master/rpc/src/rpc.rs#L924-L929) are the normative baseline for this method.

## Result

The result contains:

- `slotsPerEpoch`: the number of slots in a normal epoch.
- `leaderScheduleSlotOffset`: the slot offset used to calculate leader schedules.
- `warmup`: whether the cluster has warmup epochs.
- `firstNormalEpoch`: the first epoch with `slotsPerEpoch` slots.
- `firstNormalSlot`: the first slot in `firstNormalEpoch`.

All five fields are unsigned 64-bit integers except `warmup`, which is a boolean. Agave reads this schedule from the finalized bank's genesis configuration. Because the schedule is genesis metadata, the method has no commitment parameter.

## Implementation notes

- [**Agave**](../../implementations/agave.md): reference implementation. See the pinned [request handler](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L3148-L3151) and [processor](https://github.com/anza-xyz/agave/blob/6dd9d38771e46103b9680357a855804165612602/rpc/src/rpc.rs#L924-L929).
- [**Superbank**](../../implementations/superbank.md): at [`42c7175`](https://github.com/solana-rpc/superbank/tree/42c71758a7bee6a9570d05d99fb91e14e785a650) the response is read from the genesis configured with `GENESIS_PATH`, the same schedule its `getInflationReward` epoch math uses. When `GENESIS_PATH` is unset it falls back to the production no-warmup schedule (`slotsPerEpoch: 432000`, `leaderScheduleSlotOffset: 432000`, `warmup: false`, `firstNormalEpoch: 0`, `firstNormalSlot: 0`), which is correct for mainnet and devnet but not for a cluster with a different schedule.
