import { createServerAdapter } from "../dist/index.js";
const adapter = createServerAdapter();
if (adapter.type !== "prime_remote" || typeof adapter.execute !== "function" || typeof adapter.testEnvironment !== "function") throw new Error("invalid prime_remote package");
console.log("prime_remote package verification passed");
