// Registers a tiny module resolver so Node's built-in TypeScript support
// (type stripping, Node >= 22.18) can run tests against src/ without a bundler.
// Usage: node --import ./tests/setup/register.mjs --test "tests/**/*.test.ts"
import { register } from "node:module";

register("./resolve-hooks.mjs", import.meta.url);
