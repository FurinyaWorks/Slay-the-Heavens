'use strict';

// Opt-in NODE_OPTIONS preload for the existing Lua fixture workers.
// Fengari's CLI has no injection API for a host-side hook.
const { createHash } = require('node:crypto');
const { readFileSync, realpathSync, writeFileSync } = require('node:fs');
const { join, relative, resolve } = require('node:path');
const { createRequire } = require('node:module');
const { threadId } = require('node:worker_threads');

const { STH_COVERAGE_ROOT: root, STH_COVERAGE_DIR: directory } = process.env;
if (root && directory) {
  if (resolve(process.argv[1] || '.') === join(root, 'scripts/test-lua.mjs')) {
    if (process.argv[2]) process.env.STH_COVERAGE_FIXTURE = process.argv[2];
  }
  if (process.env.STH_COVERAGE_FIXTURE) {
    try { instrument(root, directory, process.env.STH_COVERAGE_FIXTURE); }
    catch (error) { process.stderr.write(`Coverage hook unavailable: ${error.message}\n`); }
  }
}

function instrument(root, directory, fixture) {
  const { sources, fengari } = JSON.parse(readFileSync(join(directory, 'plan.json'), 'utf8'));
  const runtimeRequire = createRequire(join(root, 'package.json'));
  const version = runtimeRequire('fengari/package.json').version;
  if (version !== fengari) throw new Error('Fengari coverage version mismatch');
  // Initialize Fengari core in its package order before the libraries capture
  // the state and file-loader exports.
  const { to_jsstring } = runtimeRequire('fengari/src/fengaricore.js');
  runtimeRequire('fengari/src/luaconf.js');
  const luaApi = runtimeRequire('fengari/src/lua.js');
  const aux = runtimeRequire('fengari/src/lauxlib.js');
  const { LUA_HOOKLINE, LUA_MASKLINE, LUA_OK, lua_topointer } = luaApi;
  const vm = runtimeRequire('fengari/src/ldo.js');
  const prototypes = new WeakMap();
  const files = new Map();
  const unknown = new Set();
  const errors = new Set();
  const setHook = luaApi.lua_sethook;
  let states = 0, observed = false, traceFailed = false;

  function sourcePath(filename) {
    return relative(root, resolve(filename)).replaceAll('\\', '/');
  }

  function register(proto, key, hits) {
    prototypes.set(proto, hits[key] ??= new Set());
    proto.p.forEach((child, index) => register(child, `${key}.${index}`, hits));
  }

  for (const name of ['luaL_loadfile', 'luaL_loadfilex']) {
    const load = aux[name];
    aux[name] = (lua, filename, ...args) => {
      const status = load(lua, filename, ...args);
      if (!filename) return status;
      const absolute = resolve(to_jsstring(filename));
      const file = sourcePath(absolute);
      if (!Object.hasOwn(sources, file)) return status;
      try {
        const hash = createHash('sha256').update(readFileSync(absolute)).digest('hex');
        if (status !== LUA_OK || realpathSync(absolute) !== absolute || hash !== sources[file]) unknown.add(file);
        else {
          if (!files.has(file)) files.set(file, {});
          register(lua_topointer(lua, -1).p, '0', files.get(file));
        }
      } catch {
        unknown.add(file);
      }
      return status;
    };
  }

  function recordLine(state, line) {
    observed = true;
    const proto = state.ci.func.value.p;
    const hit = prototypes.get(proto);
    if (hit) hit.add(line);
    else if (hit === undefined) {
      const name = proto.source ? to_jsstring(proto.source.getstr()) : '';
      const file = name.startsWith('@') && sourcePath(name.slice(1));
      if (file && Object.hasOwn(sources, file)) unknown.add(file);
      prototypes.set(proto, null);
    }
  }

  const createState = aux.luaL_newstate;
  aux.luaL_newstate = () => {
    const state = createState();
    states++;
    // Fengari copies the hook into new coroutines.
    try { setHook(state, recordLine, LUA_MASKLINE, 0); }
    catch (error) { errors.add(`Cannot start line collection: ${error.message}`); }
    return state;
  };
  const dispatch = vm.luaD_hook;
  vm.luaD_hook = (state, event, line) => {
    // Fengari has already selected a line event. No Lua callback runs here,
    // so there is no stack frame to construct.
    if (state.hook === recordLine && event === LUA_HOOKLINE) {
      if (!traceFailed) {
        try { recordLine(state, line); }
        catch (error) {
          traceFailed = true;
          errors.add(`Cannot attribute Fengari line events: ${error.message}`);
        }
      }
    } else dispatch(state, event, line);
  };
  luaApi.lua_sethook = (lua, ...args) => {
    errors.add('A fixture replaced the Fengari coverage hook');
    return setHook(lua, ...args);
  };

  process.on('exit', () => {
    if (!states) return;
    if (!observed) errors.add('Fengari produced no coverage line events');
    const hits = Object.fromEntries([...files].map(([file, points]) =>
      [file, Object.fromEntries(Object.entries(points).map(([key, lines]) => [key, [...lines].sort((a,b) => a-b)]))]));
    try {
      writeFileSync(join(directory, `${process.pid}-${threadId}.json`), JSON.stringify({
        fixture, version, hits, unknown: [...unknown], errors: [...errors]
      }), { flag: 'wx' });
    } catch (error) { process.stderr.write(`Coverage trace unavailable: ${error.message}\n`); }
  });
}
