import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export function discoverLuaFixtures(root = process.cwd()) {
  return readdirSync(join(root, 'tests/lua')).filter(file => file.endsWith('.lua'))
    .sort().map(file => `tests/lua/${file}`);
}
