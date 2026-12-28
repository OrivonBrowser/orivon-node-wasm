# What V8 15.6.75 changed for the port, name by name

The port was written for V8 15.4.80. `python3 scripts/port-list.py <v8 15.4.80.11> <v8 15.6.75> <the patched v8> --check patches/v8/OPERATIONS.md` lists every Maglev node, assembler function, Turboshaft operation,
machine operator, instruction code, call descriptor, builtin, root and Liftoff function that is new, gone or changed, and fails on one with no line here. No descriptor, builtin signature, relocation or RegExp function changed.
"Shared" means that V8's own code handles it with no code of the machine's.

| Name | What handles it |
|---|---|
| `LoadInt32DataViewElement`, `LoadUint32DataViewElement`, `StoreInt32DataViewElement` | Shared code in `maglev-ir.cc`, its labels as WebAssembly blocks (`BeginStructuredForwardLabelIfActive`); new in the assembler: `LoadUnsignedDataViewElement`, `ReverseByteOrderUnsigned` |
| `LoadDoubleDataViewElement`, `StoreDoubleDataViewElement` | They load and store 32-bit floats too: `LoadUnalignedFloat32`, `StoreUnalignedFloat32`, `LoadUnalignedFloat32AndReverseByteOrder`, `ReverseByteOrderAndStoreUnalignedFloat32` in `maglev-assembler-wasm-inl.h` |
| `LoadSignedIntDataViewElement`, `StoreSignedIntDataViewElement` | Gone: the three above |
| `ThrowReferenceErrorIfTdzHole`, `ThrowSuperNotCalledIfTdzHole`, `ThrowSuperAlreadyCalledIfNotTdzHole` | The structured branch of each in `maglev-ir.cc` compares with `TdzHole` |
| `ThrowReferenceErrorIfHole`, `ThrowSuperNotCalledIfHole`, `ThrowSuperAlreadyCalledIfNotHole` | Gone: the three above. The construct stubs of `builtins-wasm.cc` use `TdzHole` for the receiver as well |
| `StoreMap` | Shared; its form without a barrier takes one temporary register, since `kSupportsStoreTaggedConstant` is false |
| `CanStoreTaggedConstant`, `StoreTaggedFieldNoWriteBarrier` | False and `UNREACHABLE` on every processor but x64 and arm64, by V8's own code |
| `AssertElidedWriteBarrier` | Shared; it emits deferred code, so `CanEmitStructuredMaglev` gives way to the dispatch loop under `--verify-write-barriers` |
| `MemoryBarrier` | `atomic.fence` |
| `BuiltinContinuationDeoptFrame`, `CallKnownJSFunction`, `CreateArrayLiteral`, `CreateObjectLiteral`, `HeapConstant`, `MapPrototypeGet`, `SetPrototypeHas`, `Phi`, `TestInstanceOf`, `ValueNode` | Properties and accessors only: shared |
| `CheckedClosureOp`, `FindOrderedHashEntryOp`, `TransitionAndStoreArrayElementOp` | Hashes and effects only: lowered before instruction selection |
| `LoadOp`, `StoreOp` | `trap_on_null` is gone, and the least offset is allowed on a tagged base: the address is computed with wrapping when the offset is over 64 KiB (`PushMemoryOperand`) |
| `Simd128ConstantOp`, `Simd128ShuffleOp` | Their bytes are a `std::array` |
| `Simd128BinopOp`, `Simd128ShiftOp`, `Simd128TernaryOp`, `Simd128UnaryOp` | New questions about lanes that arm64's selection asks |
| `Simd256ConstantOp` | x64 alone |
| `Word64Add3Op`, `Word64Add3`, `VisitUint64Add3WithCarry` | `UNREACHABLE`: `machine-optimization-reducer.h` makes it on 64-bit processors alone |
| `CcmpCascadeConstantOk`, `CcmpCmpOpcode`, `EmitCascadeCcmpBranch`, `EmitCcmpCompareChain`, `SupportsCcmpBranchCascade`, `TryCascadeCcmpFuseOrEmit` | Compiled for arm64 and x64 with APX alone |
| `current_block`, `is_trapping`, `is_store_trap_on_null`, `result` | Accessors of V8's own |
| `RecordSafepointWithoutTaggedSlots` | Used by the traps and by the stack check of a large frame |
| `StoreConst`, `LiftoffAssembler` | x64 alone (`kSupportsStoreConst`); the constructor is exported |
| `Map` | A root under another name: shared |

Fields of an instruction code moved: an atomic store keeps its barrier in `RecordWriteModeField`, as a plain one does, and `MemoryAccessMode` has one trapping form, which the port never uses (it has no trap handler).

## Gaps

- The WasmFX builtins (`--wasm-wasmfx`, stack switching as WebAssembly's own instructions, off in V8) run on the `HostStack` that JSPI has (patches 0650, 0864). No place in the code can be jumped to, so a resume returns to its call with the number of the handler that takes over, and `effect_handler_dispatch` of `code-generator-wasm.cc` goes there.
- `TrappingLoad`, `TrappingStore`, `Uint64Add128`, `Uint64Sub128`, the wide multiplication and the 16-bit floats are `UNIMPLEMENTED()`, as on arm: V8 asks for none of them on a 32-bit processor without a trap handler.

## The host's stack

A deopt ends optimised code with a tail call to a builtin that runs the unoptimised frames in a loop, on the host's stack. Code that is entered from there, optimised again and left again lands in that same loop (`deopt_loop_` in `isolate.h`): one loop
serves a function however often it changes its code. `tests/compilers/osr-deopt.js` and V8's `maglev/regress-432847895` hold it.
