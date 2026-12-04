import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runLua } from '../scripts/test-lua.mjs';

test('material release retains a detached root until its native lifetime is confirmed', t => {
  const directory = mkdtempSync(join(tmpdir(), 'abyss-material-readback-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, 'material-readback.lua');
  writeFileSync(file, `
local Mount=require('abyss_material_mount')
local status=true
local root=setmetatable({},{
    __index=function(_,key)
        if status=='throw' then error('stale native handle') end
        if key=='alive' then return status end
        if key=='id' then return 42 end
    end,
})
local attached={root}
local mount={GetChildren=function()return attached end}
local roots={root}
local destroys=0
local function destroy(control)
    assert(control==root)
    destroys=destroys+1
    if destroys==1 then
        attached={}
        status='throw'
        return true
    end
    if destroys==2 then error('native destroy rejected') end
    return false
end
assert(not Mount.retire(roots,{mount},destroy))
assert(#roots==1 and roots[1]==root and #attached==0)
assert(not Mount.retire(roots,{mount},destroy))
assert(#roots==1 and roots[1]==root and destroys==2)
status=nil
assert(not Mount.retire(roots,{mount},destroy))
assert(#roots==1 and roots[1]==root and destroys==3)
status=false
assert(Mount.retire(roots,{mount},destroy))
assert(#roots==0 and destroys==3)
print('MATERIAL_READBACK_PASS')
`);
  const result = runLua(file);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /MATERIAL_READBACK_PASS/);
});
