import { ethers } from "ethers";
import { easConfig, SEPOLIA_CHAIN_ID } from "../config/eas.config";
import { EAS_SCHEMA_TYPES } from "../config/eas.schema";
import { ApiError } from "../utils/ApiError";
import { describeError } from "../utils/log";

/**
 * ARCHITECTURE RULE (spec section 3): this is the ONLY file in the codebase
 * allowed to talk to the blockchain. No controller or other service may
 * import ethers or eas.config.ts directly.
 *
 * In particular, story.service.ts must have ZERO import path to this file.
 * test/architecture.test.ts checks both rules.
 */

const eas = new ethers.Interface([
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function getAttestation(bytes32 uid) view returns ((bytes32 uid,bytes32 schema,uint64 time,uint64 expirationTime,uint64 revocationTime,bytes32 refUID,address recipient,address attester,bool revocable,bytes data))",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
]);
const abi = ethers.AbiCoder.defaultAbiCoder();

const CALL_TIMEOUT_MS = 8_000;
// The certificate id depends on the block time. If the chain drops the newest
// block, the same transaction gets another id, so one block is not enough.
const CONFIRMATIONS_NEEDED = 2;
// How far behind the tip we look before we believe a transaction was displaced.
const SETTLED_BLOCKS = 12;

const signer = new ethers.Wallet(easConfig.signerPrivateKey);
const trustedSigners = new Set([signer.address.toLowerCase(), ...easConfig.previousSigners]);

let provider: ethers.JsonRpcProvider | null = null;

function node(): ethers.JsonRpcProvider {
  if (provider) return provider;
  const request = new ethers.FetchRequest(easConfig.rpcUrl);
  request.timeout = CALL_TIMEOUT_MS;
  request.setThrottleParams({ maxAttempts: 2 });
  const network = ethers.Network.from(SEPOLIA_CHAIN_ID);
  provider = new ethers.JsonRpcProvider(request, network, { staticNetwork: network, cacheTimeout: -1 });
  return provider;
}

/** One JSON-RPC call with a hard deadline. */
async function call<T>(method: string, params: unknown[]): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${method} got no answer in time`)), CALL_TIMEOUT_MS);
  });
  try {
    return await Promise.race([node().send(method, params) as Promise<T>, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Structurally impossible to pass personal data: this type only has the
 * anonymous fields. Do not widen it. Names, voices, clips and faces must
 * never reach the chain. `region` and `sdgIndicator` are free text, so
 * certificate.schema.ts refuses contact details there and the admin page
 * warns about names.
 */
export interface AttestPayload {
  region: string;
  milestoneDate: Date;
  sdgIndicator: string;
  coverageAmount: number | null;
  /** Hash of the blurred workshop photo. Never the photo or its address. */
  imageHash: string | null;
}

export interface SignedAttestation {
  rawTransaction: string;
  txHash: string;
  nonce: number;
  signerAddress: string;
}

function encodePayload(p: AttestPayload): string {
  return abi.encode(EAS_SCHEMA_TYPES, [
    p.region,
    BigInt(Math.floor(p.milestoneDate.getTime() / 1000)),
    p.sdgIndicator,
    BigInt(p.coverageAmount ?? 0),
    ethers.ZeroHash, // mediaHash: the story does not exist yet when a certificate is issued
    p.imageHash ?? ethers.ZeroHash,
  ]);
}

export const signerAddress = signer.address;

/**
 * Builds and signs the transaction. Nothing is sent, so any error here is
 * certain: no certificate exists. The caller stores the result first and only
 * then calls broadcast().
 */
export async function signAttestation(payload: AttestPayload, lowestFreeNonce: number): Promise<SignedAttestation> {
  try {
    const chainId = Number(await call<string>("eth_chainId", []));
    if (chainId !== SEPOLIA_CHAIN_ID) {
      console.error(`[chain] SEPOLIA_RPC_URL points to chain ${chainId}, expected ${SEPOLIA_CHAIN_ID}`);
      throw new ApiError(502, "The server is connected to the wrong network. Nothing was issued.");
    }
    const data = eas.encodeFunctionData("attest", [
      {
        schema: easConfig.schemaUID,
        data: {
          recipient: ethers.ZeroAddress,
          expirationTime: 0n,
          revocable: true,
          refUID: ethers.ZeroHash,
          data: encodePayload(payload),
          value: 0n,
        },
      },
    ]);
    const to = easConfig.easContractAddress;
    const [pending, gas, balance, block, tip] = await Promise.all([
      call<string>("eth_getTransactionCount", [signer.address, "pending"]),
      call<string>("eth_estimateGas", [{ from: signer.address, to, data }]),
      call<string>("eth_getBalance", [signer.address, "latest"]),
      call<{ baseFeePerGas: string }>("eth_getBlockByNumber", ["latest", false]),
      call<string>("eth_maxPriorityFeePerGas", []),
    ]);
    const gasLimit = (BigInt(gas) * 12n) / 10n;
    const maxPriorityFeePerGas = BigInt(tip);
    const maxFeePerGas = BigInt(block.baseFeePerGas) * 3n + maxPriorityFeePerGas;
    if (BigInt(balance) < gasLimit * maxFeePerGas) throw noFunds();

    const nonce = Math.max(Number(pending), lowestFreeNonce);
    const rawTransaction = await signer.signTransaction({
      type: 2, chainId: SEPOLIA_CHAIN_ID, to, data, nonce, gasLimit, maxFeePerGas, maxPriorityFeePerGas,
    });
    return { rawTransaction, txHash: ethers.keccak256(rawTransaction), nonce, signerAddress: signer.address };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("[chain] could not prepare the transaction:", describeError(err));
    if (/insufficient funds/i.test(String((err as Error).message))) throw noFunds();
    if (/revert/i.test(String((err as Error).message))) {
      throw new ApiError(502, "The certificate contract refused this request. Nothing was issued. Check EAS_SCHEMA_UID.");
    }
    throw new ApiError(503, "The test network cannot be reached right now. Nothing was issued.");
  }
}

const noFunds = () =>
  new ApiError(502, "The wallet that signs certificates has too little test ETH. Nothing was issued. Add test ETH, then try again.");

/**
 * Hands a stored transaction to the network. Safe to repeat: the same signed
 * bytes can be mined only once. The answer is a hint, never proof. Whether it
 * arrived is decided by lookUpTransaction().
 */
export async function broadcast(rawTransaction: string): Promise<{ problem: string | null }> {
  try {
    await call("eth_sendRawTransaction", [rawTransaction]);
    return { problem: null };
  } catch (err) {
    const message = String((err as { error?: { message?: string } }).error?.message ?? (err as Error).message);
    if (/already known|already imported|nonce too low|known transaction/i.test(message)) return { problem: null };
    console.error("[chain] broadcast gave no clear answer:", describeError(err));
    return {
      problem: /insufficient funds/i.test(message)
        ? "The wallet that signs certificates has too little test ETH. Add test ETH, then check again."
        : "The test network did not answer clearly. We are checking whether the certificate arrived.",
    };
  }
}

export type TransactionOutcome =
  | { state: "confirmed"; certificateId: string }
  | { state: "waiting" }
  | { state: "never" } // certain that it created nothing and never will
  | { state: "unknown" }; // the network cannot be asked right now

interface Receipt {
  status: string;
  blockNumber: string;
  logs: { address: string; topics: string[]; data: string }[];
}

export async function lookUpTransaction(tx: { txHash: string; nonce: number; signerAddress: string }): Promise<TransactionOutcome> {
  try {
    const receipt = await call<Receipt | null>("eth_getTransactionReceipt", [tx.txHash]);
    const tip = Number(await call<string>("eth_blockNumber", []));
    if (!receipt) {
      const settled = ethers.toQuantity(Math.max(0, tip - SETTLED_BLOCKS));
      const used = Number(await call<string>("eth_getTransactionCount", [tx.signerAddress, settled]));
      if (used <= tx.nonce) return { state: "waiting" };
      // Another transaction took this place in the wallet's order some time
      // ago. Ask once more, because nodes can lag, then call it final.
      const again = await call<Receipt | null>("eth_getTransactionReceipt", [tx.txHash]);
      return { state: again ? "waiting" : "never" };
    }
    if (tip - Number(receipt.blockNumber) + 1 < CONFIRMATIONS_NEEDED) return { state: "waiting" };
    if (BigInt(receipt.status) === 0n) return { state: "never" };
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== easConfig.easContractAddress.toLowerCase()) continue;
      const parsed = eas.parseLog(log);
      if (parsed?.name === "Attested") return { state: "confirmed", certificateId: String(parsed.args.uid).toLowerCase() };
    }
    console.error(`[chain] ${tx.txHash} succeeded but holds no Attested event`);
    return { state: "unknown" };
  } catch (err) {
    console.error("[chain] could not look up a transaction:", describeError(err));
    return { state: "unknown" };
  }
}

export interface ChainRecord {
  region: string;
  milestoneDate: Date;
  sdgIndicator: string;
  coverageAmount: number | null;
  imageHash: string | null;
  recordedAt: Date;
  signedBy: string;
}

export type ChainAnswer =
  | { state: "valid"; record: ChainRecord }
  | { state: "revoked"; record: ChainRecord; revokedAt: Date }
  | { state: "not_ours" } // exists, but another schema or another signer wrote it
  | { state: "not_found" }
  | { state: "unavailable" };

/** Reads one certificate and checks existence, schema, signer and revocation. Never throws. */
export async function readCertificate(certificateId: string): Promise<ChainAnswer> {
  try {
    const data = eas.encodeFunctionData("getAttestation", [certificateId]);
    const raw = await call<string>("eth_call", [{ to: easConfig.easContractAddress, data }, "latest"]);
    const [a] = eas.decodeFunctionResult("getAttestation", raw);
    if (a.uid === ethers.ZeroHash) return { state: "not_found" };
    if (String(a.schema).toLowerCase() !== easConfig.schemaUID || !trustedSigners.has(String(a.attester).toLowerCase())) {
      return { state: "not_ours" };
    }
    const [region, date, sdgIndicator, coverage, , imageHash] = abi.decode(EAS_SCHEMA_TYPES, a.data);
    const record: ChainRecord = {
      region,
      milestoneDate: new Date(Number(date) * 1000),
      sdgIndicator,
      // The form only accepts 1 or more, so 0 always means "not given".
      coverageAmount: coverage === 0n ? null : Number(coverage),
      imageHash: imageHash === ethers.ZeroHash ? null : imageHash,
      recordedAt: new Date(Number(a.time) * 1000),
      signedBy: a.attester,
    };
    return a.revocationTime === 0n
      ? { state: "valid", record }
      : { state: "revoked", record, revokedAt: new Date(Number(a.revocationTime) * 1000) };
  } catch (err) {
    console.error("[chain] could not read a certificate:", describeError(err));
    return { state: "unavailable" };
  }
}
