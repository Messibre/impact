import "dotenv/config";
import { ethers } from "ethers";
import { EAS_SCHEMA_DEFINITION } from "../src/config/eas.schema";

/**
 * ONE-TIME script (spec section 5): registers the EAS schema on Sepolia and
 * prints its id for EAS_SCHEMA_UID. Run by hand: npm run eas:register-schema
 * Running it again sends nothing: the id depends only on the schema text.
 */
const SEPOLIA_SCHEMA_REGISTRY = "0x0a7e2ff54e76b8e6659aedc9103fb21c038050d0";

async function main() {
  const { SEPOLIA_RPC_URL, SIGNER_PRIVATE_KEY, EAS_SCHEMA_REGISTRY_ADDRESS } = process.env;
  if (!SEPOLIA_RPC_URL || !SIGNER_PRIVATE_KEY) throw new Error("Set SEPOLIA_RPC_URL and SIGNER_PRIVATE_KEY first.");

  const uid = ethers.solidityPackedKeccak256(["string", "address", "bool"], [EAS_SCHEMA_DEFINITION, ethers.ZeroAddress, true]);
  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL, 11155111);
  if ((await provider.send("eth_chainId", [])) !== "0xaa36a7") throw new Error("SEPOLIA_RPC_URL is not a Sepolia node.");

  const registry = new ethers.Contract(
    ethers.isAddress(EAS_SCHEMA_REGISTRY_ADDRESS) ? EAS_SCHEMA_REGISTRY_ADDRESS : SEPOLIA_SCHEMA_REGISTRY,
    [
      "function getSchema(bytes32 uid) view returns ((bytes32 uid, address resolver, bool revocable, string schema))",
      "function register(string schema, address resolver, bool revocable) returns (bytes32)",
    ],
    new ethers.Wallet(SIGNER_PRIVATE_KEY, provider)
  );
  if ((await registry.getSchema(uid)).uid === ethers.ZeroHash) {
    const tx = await registry.register(EAS_SCHEMA_DEFINITION, ethers.ZeroAddress, true);
    console.log("Sent, waiting for confirmation:", tx.hash);
    await tx.wait(2);
  } else {
    console.log("This schema is already registered. Nothing was sent.");
  }
  console.log(`EAS_SCHEMA_UID=${uid}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err.shortMessage ?? err.message);
    process.exit(1);
  }
);
