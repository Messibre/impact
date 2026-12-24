import { FakeChain } from "./fakes/fakeChain";
import { FakeCloudinary } from "./fakes/fakeCloudinary";

/**
 * Local stand-ins for Sepolia and Cloudinary. Run `npm run dev:fakes`, then
 * put the printed values into .env. Nothing here reaches the internet.
 *
 *   curl -X POST http://127.0.0.1:8545/mode/down        chain is unreachable
 *   curl -X POST http://127.0.0.1:8545/mode/no-mining   transactions wait
 *   curl -X POST http://127.0.0.1:8545/mode/ok          back to normal
 *   curl -X POST http://127.0.0.1:8545/revoke/0x...     revoke a certificate
 */
async function main() {
  await new FakeChain().start(8545);
  await new FakeCloudinary().start(8546);
  // The key is the well-known second test key of local Ethereum tools. It holds nothing.
  console.log(`Stand-ins are running. Use these values in .env:

SEPOLIA_RPC_URL=http://127.0.0.1:8545
SIGNER_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
EAS_SCHEMA_UID=0x776c2a51230590510ecbdeaac00e822d62eef4c8a38414fd8bc7bd6d2d61b2cf
CLOUDINARY_URL=cloudinary://key:secret@demo?upload_prefix=http://127.0.0.1:8546
CLOUDINARY_CLOUD_NAME=demo
CLOUDINARY_API_KEY=key
CLOUDINARY_API_SECRET=secret`);
}
main();
