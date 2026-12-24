import http from "http";
import { AddressInfo } from "net";
import { ethers } from "ethers";

/**
 * A tiny stand-in for a Sepolia node plus the EAS contract, reachable over
 * JSON-RPC on localhost. Tests and `npm run dev:fakes` point SEPOLIA_RPC_URL
 * here, so the real chain.service.ts runs and nothing leaves this machine.
 */

const EAS_ABI = [
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function getAttestation(bytes32 uid) view returns ((bytes32 uid,bytes32 schema,uint64 time,uint64 expirationTime,uint64 revocationTime,bytes32 refUID,address recipient,address attester,bool revocable,bytes data))",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
];
const iface = new ethers.Interface(EAS_ABI);

export interface FakeAttestation {
  uid: string;
  schema: string;
  time: bigint;
  expirationTime: bigint;
  revocationTime: bigint;
  refUID: string;
  recipient: string;
  attester: string;
  revocable: boolean;
  data: string;
}

interface MinedTx {
  hash: string;
  from: string;
  to: string;
  nonce: number;
  block: number;
  status: 0 | 1;
  uid: string | null;
  schema: string | null;
}

/** How the node misbehaves. Every mode is a real failure seen with RPC providers. */
export type ChainMode =
  | "ok"
  | "down" // HTTP 503 for every call
  | "hang" // never answers
  | "lose-send-answer" // accepts the transaction, then drops the connection
  | "refuse-send" // drops the connection before accepting the transaction
  | "no-mining" // accepts transactions but does not mine them
  | "revert"; // mines transactions as failed

export class FakeChain {
  mode: ChainMode = "ok";
  balance = ethers.parseEther("1");
  attestations = new Map<string, FakeAttestation>();
  /** Every distinct transaction the node accepted. */
  accepted = new Map<string, ethers.Transaction>();
  calls: string[] = [];
  private mined = new Map<string, MinedTx>();
  private blockNumber = 100;
  private server: http.Server | null = null;

  async start(port = 0): Promise<string> {
    this.server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const text = Buffer.concat(chunks).toString();
        // Manual control for local testing: POST /mode/<name>, POST /revoke/<uid>
        const mode = req.url?.match(/^\/mode\/([a-z-]+)$/)?.[1];
        const revoke = req.url?.match(/^\/revoke\/(0x[0-9a-f]{64})$/i)?.[1];
        if (mode || revoke) {
          if (mode) this.setMode(mode as ChainMode);
          if (revoke) this.revoke(revoke);
          return res.end("ok\n");
        }
        if (this.mode === "down") {
          res.statusCode = 503;
          return res.end("fake chain is down");
        }
        if (this.mode === "hang") return;
        let body: any;
        try {
          body = JSON.parse(text);
        } catch {
          res.statusCode = 400;
          return res.end("not JSON\n");
        }
        const list = Array.isArray(body) ? body : [body];
        const out = [];
        for (const call of list) {
          this.calls.push(call.method);
          if (call.method === "eth_sendRawTransaction") {
            if (this.mode === "refuse-send") return void req.socket.destroy();
            const answer = this.wrap(call);
            if (this.mode === "lose-send-answer") return void req.socket.destroy();
            out.push(answer);
          } else {
            out.push(this.wrap(call));
          }
        }
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(Array.isArray(body) ? out : out[0]));
      });
    });
    await new Promise<void>((r) => this.server!.listen(port, "127.0.0.1", r));
    return `http://127.0.0.1:${(this.server!.address() as AddressInfo).port}`;
  }

  async stop() {
    this.server?.closeAllConnections();
    await new Promise((r) => (this.server ? this.server.close(r) : r(null)));
  }

  setMode(mode: ChainMode) {
    this.mode = mode;
    if (mode === "ok") {
      for (const tx of this.accepted.values()) this.mine(tx);
    }
  }

  reset() {
    this.mode = "ok";
    this.balance = ethers.parseEther("1");
    this.calls = [];
  }

  revoke(uid: string) {
    const a = this.attestations.get(uid.toLowerCase());
    if (a) a.revocationTime = BigInt(Math.floor(Date.now() / 1000));
  }

  private wrap(call: { id: number; method: string; params: any[] }) {
    try {
      return { jsonrpc: "2.0", id: call.id, result: this.handle(call.method, call.params ?? []) };
    } catch (err) {
      return { jsonrpc: "2.0", id: call.id, error: { code: -32000, message: (err as Error).message } };
    }
  }

  private nonceOf(address: string): number {
    return [...this.accepted.values()].filter((t) => t.from?.toLowerCase() === address.toLowerCase()).length;
  }

  private handle(method: string, params: any[]): unknown {
    // Time passes: every status question sees a newer block, so confirmations grow.
    if (method === "eth_blockNumber") return ethers.toQuantity(++this.blockNumber);
    switch (method) {
      case "eth_chainId":
        return "0xaa36a7";
      case "net_version":
        return "11155111";
      case "eth_getBalance":
        return ethers.toQuantity(this.balance);
      case "eth_getCode":
        return "0x60";
      case "eth_estimateGas":
        return "0x493e0";
      case "eth_gasPrice":
      case "eth_maxPriorityFeePerGas":
        return "0x3b9aca00";
      case "eth_getTransactionCount": {
        const mined = [...this.mined.values()].filter(
          (t) => t.from.toLowerCase() === String(params[0]).toLowerCase()
        ).length;
        return ethers.toQuantity(params[1] === "pending" ? this.nonceOf(params[0]) : mined);
      }
      case "eth_getBlockByNumber":
        return this.block();
      case "eth_call":
        return this.ethCall(params[0]);
      case "eth_sendRawTransaction":
        return this.send(params[0]);
      case "eth_getTransactionByHash":
        return this.transaction(params[0]);
      case "eth_getTransactionReceipt":
        return this.receipt(params[0]);
      case "eth_getLogs":
        return [];
      default:
        throw new Error(`fake chain: method ${method} is not supported`);
    }
  }

  private send(raw: string): string {
    const tx = ethers.Transaction.from(raw);
    const hash = tx.hash!;
    if (this.accepted.has(hash)) throw new Error("already known");
    if (tx.nonce < this.nonceOf(tx.from!)) throw new Error("nonce too low");
    this.accepted.set(hash, tx);
    if (this.mode !== "no-mining") this.mine(tx);
    return hash;
  }

  private mine(tx: ethers.Transaction) {
    if (this.mined.has(tx.hash!)) return;
    const block = ++this.blockNumber;
    const failed = this.mode === "revert";
    let uid: string | null = null;
    let schema: string | null = null;
    if (!failed) {
      const [request] = iface.decodeFunctionData("attest", tx.data);
      schema = request.schema as string;
      uid = ethers.keccak256(ethers.concat([tx.hash!, ethers.toBeHex(block, 32)]));
      this.attestations.set(uid, {
        uid,
        schema,
        time: BigInt(Math.floor(Date.now() / 1000)),
        expirationTime: request.data.expirationTime,
        revocationTime: 0n,
        refUID: request.data.refUID,
        recipient: request.data.recipient,
        attester: tx.from!,
        revocable: request.data.revocable,
        data: request.data.data,
      });
    }
    this.mined.set(tx.hash!, {
      hash: tx.hash!, from: tx.from!, to: tx.to!, nonce: tx.nonce, block, status: failed ? 0 : 1, uid, schema,
    });
  }

  private ethCall(tx: { data?: string; input?: string }): string {
    const data = tx.data ?? tx.input ?? "0x";
    const parsed = iface.parseTransaction({ data });
    if (parsed?.name === "attest") return iface.encodeFunctionResult("attest", [ethers.ZeroHash]);
    if (parsed?.name !== "getAttestation") throw new Error("execution reverted");
    const a = this.attestations.get(String(parsed.args[0]).toLowerCase());
    const z = ethers.ZeroHash;
    return iface.encodeFunctionResult("getAttestation", [
      a ?? {
        uid: z, schema: z, time: 0n, expirationTime: 0n, revocationTime: 0n, refUID: z,
        recipient: ethers.ZeroAddress, attester: ethers.ZeroAddress, revocable: false, data: "0x",
      },
    ]);
  }

  private block() {
    return {
      number: ethers.toQuantity(this.blockNumber), hash: ethers.id(String(this.blockNumber)), parentHash: ethers.ZeroHash,
      timestamp: ethers.toQuantity(Math.floor(Date.now() / 1000)), nonce: "0x0000000000000000", difficulty: "0x0",
      gasLimit: "0x1c9c380", gasUsed: "0x0", miner: ethers.ZeroAddress, extraData: "0x",
      baseFeePerGas: "0x3b9aca00", transactions: [],
    };
  }

  private transaction(hash: string) {
    const tx = this.accepted.get(hash);
    if (!tx) return null;
    const mined = this.mined.get(hash);
    return {
      hash, type: "0x2", chainId: "0xaa36a7", nonce: ethers.toQuantity(tx.nonce), from: tx.from, to: tx.to,
      gas: ethers.toQuantity(tx.gasLimit), gasPrice: "0x3b9aca00", maxFeePerGas: ethers.toQuantity(tx.maxFeePerGas ?? 0n),
      maxPriorityFeePerGas: ethers.toQuantity(tx.maxPriorityFeePerGas ?? 0n), value: "0x0", input: tx.data, accessList: [],
      r: tx.signature!.r, s: tx.signature!.s, v: ethers.toQuantity(tx.signature!.yParity),
      blockNumber: mined ? ethers.toQuantity(mined.block) : null,
      blockHash: mined ? ethers.id(String(mined.block)) : null,
      transactionIndex: mined ? "0x0" : null,
    };
  }

  private receipt(hash: string) {
    const m = this.mined.get(hash);
    if (!m) return null;
    const blockHash = ethers.id(String(m.block));
    const logs = [];
    if (m.uid) {
      const { data, topics } = iface.encodeEventLog("Attested", [ethers.ZeroAddress, m.from, m.uid, m.schema]);
      logs.push({
        address: m.to, topics, data, blockNumber: ethers.toQuantity(m.block), blockHash,
        transactionHash: hash, transactionIndex: "0x0", logIndex: "0x0", removed: false,
      });
    }
    return {
      transactionHash: hash, transactionIndex: "0x0", blockHash, blockNumber: ethers.toQuantity(m.block), from: m.from,
      to: m.to, contractAddress: null, cumulativeGasUsed: "0x5208", gasUsed: "0x5208", effectiveGasPrice: "0x3b9aca00",
      logs, logsBloom: "0x" + "00".repeat(256), status: ethers.toQuantity(m.status), type: "0x2",
    };
  }
}
