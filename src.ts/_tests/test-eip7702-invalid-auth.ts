import assert from "assert";

import { formatBlock, formatTransactionResponse } from "../providers/format.js";
import { getAddress, Signature, Transaction } from "../index.js";


// A real EIP-7702 transaction from BNB Smart Chain (block 134791688) whose
// authorizationList contains a tuple with an invalid yParity (0xbc). Per
// EIP-7702, a yParity only needs to fit in a uint8 for the transaction to
// be valid; an authorization with an unrecoverable signature is skipped
// during execution. So this transaction was included in a block, and
// ethers must be able to parse it.
const TX_HASH = "0x06f70990edd3d274213af827f2c789647b8634787dc3e16cfe5334a4c081029b";

const INPUT = "0x37d12719000000000000000000000000000000000000000000000000000000000000004000000000000000000000000063dc61304ace496b584068d0e3567dca333f35ef000000000000000000000000000000000000000000000000000000000000000400000000000000000000000055d398326f99059ff775485246999027b31979550000000000000000000000000e09fabb73bd3ade0a17ecc321fd13a19e81ce820000000000000000000000002c3a8ee94ddd97244a93bc48298f97d2c412f7db000000000000000000000000bb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c";

const AUTH_R = "0xc143ea056dd2f62a128808cc0c47d9477f9080c080a037437ba52140dbac1d7d";
const AUTH_S = "0xc65cdb58531e038930c82314817f91cb8d8ea36a2bd0a001e134479d567b8595";

function getRpcTx(): any {
    return {
        accessList: [ ],
        authorizationList: [
            {
                address: "0x365ba4ce56e75ed5145c16f09fd1b2456e962f45",
                chainId: "0x38",
                nonce: "0x0",
                r: AUTH_R,
                s: AUTH_S,
                yParity: "0xbc"
            }
        ],
        blockHash: "0x2c0db713c84846f61cbd7a436cbcedcfa795b0690faa0c432c194667d65723bb",
        blockNumber: "0x808c208",
        chainId: "0x38",
        from: "0x3983e854ec290c53c23c3d99632451f5b3210f21",
        gas: "0xdbba0",
        gasPrice: "0x2faf080",
        hash: TX_HASH,
        input: INPUT,
        maxFeePerGas: "0x5f5e100",
        maxPriorityFeePerGas: "0x2faf080",
        nonce: "0x43",
        r: "0xc7c139f85a33703ee062c6a59cd72dd658941ee8e46aabc61a38856465a35af9",
        s: "0x30ef0237e3f21417236fe30bfe7a6b961735497d21cae035e8774452e7a28c9d",
        to: "0x0c2a568bcd85c61079b0db703c92f23ff91d7f9c",
        transactionIndex: "0x33",
        type: "0x4",
        v: "0x1",
        value: "0x0",
        yParity: "0x1"
    };
}

describe("Test Signature with an invalid EIP-7702 yParity", function() {
    const sig = Signature.from({ r: AUTH_R, s: AUTH_S, yParity: <any>0xbc });

    it("is created but is not valid", function() {
        assert.equal(sig.isValid(), false);
        assert.equal(sig._yParity, 0xbc);
        assert.equal(sig.r, AUTH_R);
        assert.equal(sig._s, AUTH_S);
    });

    it("throws when accessing the checked yParity/v", function() {
        assert.throws(() => sig.yParity, /invalid yParity; use \._yParity/);
        assert.throws(() => sig.v, /invalid yParity; use \._yParity/);
        assert.throws(() => sig.serialized, /non-canonical s|invalid yParity/);
        assert.throws(() => sig.getCanonical(), /cannot canonicalize/);
    });

    it("survives clone, toJSON and toString", function() {
        const clone = sig.clone();
        assert.equal(clone._yParity, 0xbc);
        assert.equal(clone.isValid(), false);

        const json = sig.toJSON();
        assert.equal(json.yParity, 0xbc);
        const fromJson = Signature.from(json);
        assert.equal(fromJson._yParity, 0xbc);
        assert.equal(fromJson._s, AUTH_S);

        assert.ok(sig.toString().indexOf("valid: false") >= 0);
    });

    it("still rejects a yParity that does not fit in a uint8", function() {
        assert.throws(() => {
            Signature.from({ r: AUTH_R, s: AUTH_S, yParity: <any>256 });
        }, /invalid yParity/);
    });

    it("leaves valid signatures unchanged", function() {
        const sig = Signature.from({ r: AUTH_R, s: AUTH_S, yParity: 1 });
        assert.equal(sig.yParity, 1);
        assert.equal(sig._yParity, 1);
        assert.equal(sig.v, 28);

        // Setting v clears an invalid yParity
        const bad = Signature.from({ r: AUTH_R, s: AUTH_S, yParity: <any>5 });
        bad.v = 27;
        assert.equal(bad.yParity, 0);
    });
});

describe("Test EIP-7702 transactions with an invalid authorization", function() {

    it("formats the JSON-RPC transaction, keeping the authorization", function() {
        const tx = formatTransactionResponse(getRpcTx());
        assert.equal(tx.hash, TX_HASH);
        assert.ok(tx.authorizationList);
        assert.equal(tx.authorizationList.length, 1);

        const auth = tx.authorizationList[0];
        assert.equal(auth.address, getAddress("0x365ba4ce56e75ed5145c16f09fd1b2456e962f45"));
        assert.equal(auth.chainId, BigInt(0x38));
        assert.equal(auth.nonce, BigInt(0));
        assert.equal(auth.signature.isValid(), false);
        assert.equal(auth.signature._yParity, 0xbc);
    });

    it("formats a block containing the transaction", function() {
        const block = formatBlock({
            hash: "0x2c0db713c84846f61cbd7a436cbcedcfa795b0690faa0c432c194667d65723bb",
            parentHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
            number: "0x808c208",
            timestamp: "0x6921f000",
            nonce: "0x0000000000000000",
            difficulty: "0x2",
            gasLimit: "0x5f5e100",
            gasUsed: "0xdbba0",
            miner: "0x0000000000000000000000000000000000000000",
            extraData: "0x",
            baseFeePerGas: "0x0",
            transactions: [ getRpcTx() ]
        });

        assert.equal(block.transactions.length, 1);
        const tx: any = block.transactions[0];
        assert.equal(tx.authorizationList[0].signature._yParity, 0xbc);
    });

    it("re-serializes to the exact on-chain transaction hash", function() {
        const raw = formatTransactionResponse(getRpcTx());
        const tx = Transaction.from({
            type: 4,
            chainId: raw.chainId,
            nonce: raw.nonce,
            gasLimit: raw.gasLimit,
            maxFeePerGas: raw.maxFeePerGas,
            maxPriorityFeePerGas: raw.maxPriorityFeePerGas,
            to: raw.to,
            value: raw.value,
            data: raw.data,
            accessList: raw.accessList,
            authorizationList: raw.authorizationList,
            signature: raw.signature
        });

        assert.equal(tx.hash, TX_HASH);
        assert.equal(tx.isValid(), false);
        assert.equal(tx.from, getAddress("0x3983e854ec290c53c23c3d99632451f5b3210f21"));

        // Parse the serialized form back (the RLP path)
        const parsed = Transaction.from(tx.serialized);
        assert.equal(parsed.hash, TX_HASH);
        assert.ok(parsed.authorizationList);
        assert.equal(parsed.authorizationList[0].signature._yParity, 0xbc);
        assert.equal(parsed.serialized, tx.serialized);
    });
});
