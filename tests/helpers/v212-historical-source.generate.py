#!/usr/bin/env python3
"""Reproduce the historical source proof from fixed Git objects and the unchanged runtime receipt.

Run from the repository root. --check leaves the proof and helper untouched.
The manifest selects actual read paths; no historical assertion or archive is regenerated.
"""
from pathlib import Path
from io import BytesIO
import argparse, gzip, hashlib, json, re, subprocess

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
folder = Path('tests/helpers')
spec = json.loads((folder / 'v212-historical-source.manifest.json').read_text())

def git(*args):
    return subprocess.check_output(['git', *args])

verified_commits = set()
def commit(ref):
    assert re.fullmatch('[0-9a-f]{40}', ref), 'fixed full Git commit identity'
    if ref not in verified_commits:
        assert git('rev-parse', ref + '^{commit}').decode().strip() == ref, 'actual Git commit identity'
        verified_commits.add(ref)
    return ref

def tree(ref):
    commit(ref)
    files = {}
    for entry in git('ls-tree', '-rz', ref).split(b'\0'):
        if entry:
            info, path = entry.split(b'\t', 1)
            _, kind, oid = info.decode().split()
            if kind == 'blob':
                files[path.decode()] = oid
    return files

reader = subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
def source(oid):
    reader.stdin.write((oid + '\n').encode()); reader.stdin.flush()
    header = reader.stdout.readline().split()
    assert header[1] == b'blob', header
    value = reader.stdout.read(int(header[2])); assert reader.stdout.read(1) == b'\n'
    return value

def binding(value, full=False, oid=None):
    text = value.decode('utf8'); assert '\r' not in text, 'Git predecessors must use LF'
    blob = hashlib.sha1(b'blob ' + str(len(value)).encode() + b'\0' + value).hexdigest()
    assert oid is None or blob == oid, 'Git blob identity'
    result = {'sha256': hashlib.sha256(value).hexdigest(), 'gitBlob': blob}
    if full: result['source'] = text
    return result

before, after = spec['beforeCommit'], spec['afterCommit']
old, current = tree(before), tree(after)
files = {}
for path, metadata in sorted(spec['gitSources'].items()):
    prior_ref = commit(metadata.get('beforeCommit', before))
    prior_oid = git('rev-parse', prior_ref + ':' + path).decode().strip()
    after_ref = metadata.get('afterCommit', after)
    after_oid = current.get(path) if after_ref == after else tree(after_ref).get(path)
    files[path] = {'before': binding(source(prior_oid), True, prior_oid),
                   'after': binding(source(after_oid), oid=after_oid) if after_oid else None, **metadata}

runtime = {path: binding(source(oid), oid=oid) for path, oid in current.items()
           if path == 'config/architecture.json' or path.startswith('src/lua/') and path.endswith('.lua')}
# Reconstruct the independent original receipt from actual Git predecessors.
# Its original key order and optional gitBlob fields are identity metadata,
# never source content. This avoids importing the proof being regenerated.
receipt, restored_runtime = {}, {}
for path, prior_ref in spec['runtimeOrigins'].items():
    commit(prior_ref)
    prior_oid = git('rev-parse', prior_ref + ':' + path).decode().strip()
    restored = binding(source(prior_oid), True, prior_oid)
    restored_runtime[path] = restored
    row = {'source': restored['source'], 'sha256': restored['sha256']}
    if path in spec['runtimeReceipt']['gitBlobPaths']: row['gitBlob'] = restored['gitBlob']
    receipt[path] = row
receipt_bytes = json.dumps(receipt, ensure_ascii=False, separators=(',', ':')).encode()
assert hashlib.sha256(receipt_bytes).hexdigest() == spec['runtimeReceipt']['sourceEpochCurrentSha256'], 'immutable original runtime receipt reconstructed from Git'
runtime_files = {}
for path, prior in receipt.items():
    if prior and prior['sha256'] != runtime.get(path, {}).get('sha256'):
        prior_ref = spec['runtimeOrigins'][path]
        restored = restored_runtime[path]
        runtime_files[path] = {'before': restored, 'after': runtime.get(path), 'beforeCommit': prior_ref}

def inventory(entries):
    return {'js': sorted(p for p in entries if p.startswith('tests/') and p.count('/') == 1 and p.endswith('.test.mjs')),
            'lua': sorted(p for p in entries if p.startswith('tests/lua/') and p.count('/') == 2 and p.endswith('.lua'))}

old_inventory, raw_inventory = inventory(old), inventory(current)
added = {path: binding(source(current[path]), oid=current[path]) for kind in ['js', 'lua']
         for path in raw_inventory[kind] if path not in old_inventory[kind]}
checkpoint_spec = spec['menuCheckpoint']
checkpoint_ref = checkpoint_spec['commit']
checkpoint_tree = tree(checkpoint_ref)
checkpoint = {'commit': checkpoint_ref,
              'tree': git('rev-parse', checkpoint_ref + '^{tree}').decode().strip(),
              'inventory': inventory(checkpoint_tree),
              'algorithmInputs': checkpoint_spec['algorithmInputs'],
              'sources': {path: binding(source(checkpoint_tree[path]), True, checkpoint_tree[path])
                          for path in checkpoint_spec['sources']}}
assert all(path in checkpoint['sources'] for path in checkpoint['algorithmInputs'])
calibration_ref = commit(spec['calibrationCheckpoint']['commit'])
calibration_tree = tree(calibration_ref)
calibration_checkpoint = {'commit': calibration_ref,
                          'tree': git('rev-parse', calibration_ref + '^{tree}').decode().strip(),
                          'inventory': inventory(calibration_tree)}
checkpoints = {}
for name, checkpoint_spec in spec.get('historicalCheckpoints', {}).items():
    checkpoint_ref = commit(checkpoint_spec['commit'])
    checkpoint_tree = tree(checkpoint_ref)
    checkpoint_after_ref = commit(checkpoint_spec.get('afterCommit', after))
    checkpoint_after_tree = current if checkpoint_after_ref == after else tree(checkpoint_after_ref)
    checkpoint_paths = set(checkpoint_spec['paths'])
    runtime_inventory = None
    if checkpoint_spec.get('runtimeInventory'):
        # The historical discovery contract is complete. Store only changed
        # source text; unchanged files must still be read from the actual tree.
        runtime_inventory = {path: binding(source(oid), oid=oid)
                             for path, oid in checkpoint_tree.items()
                             if path == 'config/architecture.json' or path.startswith('src/lua/') and path.endswith('.lua')}
        checkpoint_paths.update(path for path in runtime_inventory
                                if checkpoint_tree[path] != checkpoint_after_tree.get(path))
    def checkpoint_after(path):
        if checkpoint_spec.get('afterWiring') and path in spec['wiring']:
            oid = git('rev-parse', spec['wiringBeforeCommit'] + ':' + path).decode().strip()
            return binding(source(oid), oid=oid)
        oid = checkpoint_after_tree.get(path)
        return binding(source(oid), oid=oid) if oid else None
    checkpoints[name] = {'commit': checkpoint_ref,
                         'tree': git('rev-parse', checkpoint_ref + '^{tree}').decode().strip(),
                         'afterCommit': checkpoint_after_ref,
                         'files': {path: {'before': binding(source(checkpoint_tree[path]), True, checkpoint_tree[path]),
                                          'after': checkpoint_after(path),
                                          **({'afterCommit': spec['wiringBeforeCommit']} if checkpoint_spec.get('afterWiring') and path in spec['wiring'] else {})}
                                   for path in sorted(checkpoint_paths)}}
    if runtime_inventory is not None:
        checkpoints[name]['runtimeInventory'] = runtime_inventory
    if checkpoint_spec.get('afterWiring'):
        checkpoints[name]['wiringAfterCommit'] = spec['wiringBeforeCommit']
        checkpoints[name]['wiringPaths'] = sorted(checkpoint_paths.intersection(spec['wiring']))
    if checkpoint_spec.get('helperInventory'):
        helpers = {}
        for path in checkpoint_spec['helperInventory']:
            oid = checkpoint_tree[path]
            raw = source(oid)
            assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest() == oid
            pointer = re.fullmatch(rb'version https://git-lfs.github.com/spec/v1\noid sha256:([0-9a-f]{64})\nsize ([0-9]+)\n', raw)
            helpers[path] = {'gitBlob': oid, 'sha256': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw)}
            if pointer:
                helpers[path].update(lfs=True, pointerSha256=helpers[path]['sha256'],
                                     sha256=pointer[1].decode(), bytes=int(pointer[2]))
        checkpoints[name]['helperInventory'] = helpers
wiring = {}
commit(spec['wiringBeforeCommit'])
for path in spec['wiring']:
    oid = git('rev-parse', spec['wiringBeforeCommit'] + ':' + path).decode().strip()
    raw = Path(path).read_bytes(); normalized = raw.replace(b'\r\n', b'\n')
    assert raw == normalized or raw == normalized.replace(b'\n', b'\r\n'), 'homogeneous wiring line endings: ' + path
    wiring[path] = {'before': binding(source(oid), True, oid),
                    'after': binding(normalized), 'currentTreeCommitted': False}
packet = {'schemaVersion': 1, 'normalization': 'LF', 'beforeCommit': before, 'afterCommit': after,
          'beforeTree': git('rev-parse', before + '^{tree}').decode().strip(),
          'afterTree': git('rev-parse', after + '^{tree}').decode().strip(),
          'files': files, 'currentRuntime': runtime,
          'inventory': {'before': old_inventory, 'after': raw_inventory, 'added': added},
          'runtimeReceipt': {**spec['runtimeReceipt'], 'paths': sorted(receipt), 'files': runtime_files}, 'wiring': wiring,
          'menuCheckpoint': checkpoint, 'calibrationCheckpoint': calibration_checkpoint,
          'historicalCheckpoints': checkpoints}
reader.stdin.close(); reader.wait()
buffer = BytesIO()
with gzip.GzipFile(filename='', mode='wb', fileobj=buffer, mtime=0, compresslevel=9) as archive:
    archive.write(json.dumps(packet, ensure_ascii=False, separators=(',', ':')).encode())
packed = buffer.getvalue()
path = folder / 'v212-historical-source.json.gz'
helper = folder / 'v212-historical-source.mjs'
text = helper.read_text()
updated, matches_hash = re.subn(r"assert.equal\(hash\(bytes\),'[0-9a-f]{64}'", f"assert.equal(hash(bytes),'{hashlib.sha256(packed).hexdigest()}'", text)
updated, matches_after = re.subn(r"assert.equal\(packet.afterCommit,'[0-9a-f]{40}'", f"assert.equal(packet.afterCommit,'{after}'", updated)
assert matches_hash == matches_after == 1, 'single fixed helper source identity'
if args.check:
    assert path.read_bytes() == packed, 'source proof differs from fixed Git and unchanged receipt regeneration'
    assert text == updated, 'helper identity differs from regenerated Git source proof'
else:
    path.write_bytes(packed)
    helper.write_text(updated)
print(json.dumps({'gitSources': len(files), 'runtimeOwners': len(runtime), 'runtimePredecessors': len(runtime_files),
                  'wiring': len(wiring), 'bytes': len(packed), 'sha256': hashlib.sha256(packed).hexdigest(),
                  'check': args.check}, ensure_ascii=False))
