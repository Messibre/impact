import { FakeChain } from "./fakes/fakeChain";
import { FakeCloudinary } from "./fakes/fakeCloudinary";

/**
 * Local stand-ins for Sepolia and Cloudinary. Run `npm run dev:fakes`, then
 * use the values in .env.fakes. Nothing here reaches the internet.
 *
 *   curl -X POST http://127.0.0.1:8545/mode/down        chain is unreachable
 *   curl -X POST http://127.0.0.1:8545/mode/no-mining   transactions wait
 *   curl -X POST http://127.0.0.1:8545/mode/ok          back to normal
 *   curl -X POST http://127.0.0.1:8545/revoke/0x...     revoke a certificate
 */
async function main() {
  console.log("fake chain:     ", await new FakeChain().start(8545));
  console.log("fake Cloudinary:", await new FakeCloudinary().start(8546));
}
main();
