import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Robustly detects whether the module identified by `importMetaUrl` is the
 * entry point invoked from the command line. Resolves the (possibly relative)
 * `process.argv[1]` to an absolute file URL before comparing, so it works under
 * `tsx src/x.ts`, `npm run`, and compiled `node dist/x.js` alike.
 */
export function isMainModule(importMetaUrl: string): boolean {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  const invokedUrl = pathToFileURL(path.resolve(argv1)).href;
  return importMetaUrl === invokedUrl;
}
