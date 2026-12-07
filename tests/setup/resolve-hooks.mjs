// Resolves the `@/` alias to src/ and extensionless relative imports to .ts files,
// mirroring tsconfig "paths" + "moduleResolution": "bundler".
import { existsSync } from "node:fs";

const SRC_URL = new URL("../../src/", import.meta.url);
const EXTENSIONS = [".ts", ".tsx", "/index.ts"];

function hasExtension(href) {
  const last = href.split("/").pop() ?? "";
  return last.includes(".");
}

export async function resolve(specifier, context, nextResolve) {
  let target = specifier;

  if (target.startsWith("@/")) {
    target = new URL(target.slice(2), SRC_URL).href;
  }

  const isLocal = target.startsWith(".") || target.startsWith("file:");
  if (isLocal && !hasExtension(target)) {
    const base = new URL(target, context.parentURL).href;
    for (const ext of EXTENSIONS) {
      const candidate = new URL(base + ext);
      if (existsSync(candidate)) {
        return nextResolve(candidate.href, context);
      }
    }
  }

  return nextResolve(target, context);
}
