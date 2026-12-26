import { getAddress, isAddress } from "ethers";
import { env } from "./env";

// Canonical EAS v0.26 deployment addresses on Sepolia. These are fixed,
// well-known public constants, used as a safe fallback if an env value is
// missing or malformed (for example one character short).
export const SEPOLIA_EAS_CONTRACT = "0xc2679fbd37d54388ce493f1db75320d236e1815e";
export const SEPOLIA_SCHEMA_REGISTRY = "0x0a7e2ff54e76b8e6659aedc9103fb21c038050d0";
export const SEPOLIA_CHAIN_ID = 11155111;

export function resolveAddress(raw: string | undefined, fallback: string, label: string): string {
  if (raw && isAddress(raw)) return getAddress(raw);
  if (raw) {
    console.warn(
      `[eas.config] ${label}="${raw}" is not a valid address; using the canonical Sepolia address ${fallback}`
    );
  }
  return getAddress(fallback);
}

// Central place for EAS/Sepolia config. Only chain.service.ts should import
// this (and the one-time script scripts/registerSchema.ts).
export const easConfig = {
  rpcUrl: env.SEPOLIA_RPC_URL,
  signerPrivateKey: env.SIGNER_PRIVATE_KEY,
  previousSigners: env.EAS_PREVIOUS_SIGNERS.map((a) => a.toLowerCase()),
  easContractAddress: resolveAddress(env.EAS_CONTRACT_ADDRESS, SEPOLIA_EAS_CONTRACT, "EAS_CONTRACT_ADDRESS"),
  schemaUID: env.EAS_SCHEMA_UID.toLowerCase(),
};
