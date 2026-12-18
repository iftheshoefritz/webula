// Stops a Jest run before any test starts when `node_modules/node_modules` is a link into another
// checkout (#2395).
//
// The container snapshot of a cloud session ships `node_modules/node_modules`, an absolute link to
// the main checkout's own node_modules. There it is harmless. A second checkout whose node_modules
// was copied with `cp -al` keeps the link, which then points at the main checkout, and Jest's
// `moduleDirectories` loads a second React: every practice-table test fails with
// "Cannot read properties of null (reading 'useCallback')", which names no cause.
// `scripts/worktree.sh` makes a second checkout without the link.

import fs from 'fs';
import path from 'path';

export function checkNodeModulesLink(rootDir: string): void {
  const nodeModules = path.join(rootDir, 'node_modules');
  const inner = path.join(nodeModules, 'node_modules');
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(inner);
  } catch {
    return;
  }
  if (!stat.isSymbolicLink()) return;
  let target: string;
  try {
    target = fs.realpathSync(inner);
  } catch {
    target = fs.readlinkSync(inner);
  }
  if (target === fs.realpathSync(nodeModules)) return;
  throw new Error(
    `${inner} is a link to ${target}, the node_modules of another checkout, so the tests would ` +
      `load a second React. Remove it with \`rm ${inner}\`, and make a second checkout with ` +
      '`scripts/worktree.sh`, not with `cp -al node_modules` by hand.',
  );
}

export default function globalSetup(globalConfig: { rootDir: string }): void {
  checkNodeModulesLink(globalConfig.rootDir);
}
