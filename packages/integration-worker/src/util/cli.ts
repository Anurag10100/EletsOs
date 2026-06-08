import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function isMainModule(importMetaUrl: string): boolean {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  return importMetaUrl === pathToFileURL(path.resolve(argv1)).href;
}
