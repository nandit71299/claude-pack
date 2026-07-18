#!/usr/bin/env node
'use strict';

const add = require('../lib/add');
const list = require('../lib/list');
const remove = require('../lib/remove');
const update = require('../lib/update');
const ui = require('../lib/ui');
const { error, warn, closePrompt } = require('../lib/utils');

const REMOVED_ADD_FLAGS = new Set(['--agent', '--skill', '--version']);

function parseFlags(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--installed') {
      flags.installed = true;
    } else if (arg === '--stacks') {
      flags.stacks = true;
    } else if (arg === '--stack') {
      flags.stack = args[i + 1];
      i += 1;
    } else if (arg === '--tag') {
      flags.tag = args[i + 1];
      i += 1;
    } else if (arg === '--port') {
      flags.port = args[i + 1];
      i += 1;
    } else if (REMOVED_ADD_FLAGS.has(arg)) {
      warn(`${arg} is no longer supported — every module installs its skill and agent together now.`);
      if (arg === '--version') i += 1;
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { flags, positional } = parseFlags(rest);

  switch (command) {
    case 'add':
      await add(positional[0], flags);
      break;
    case 'list':
      list(positional[0], flags);
      break;
    case 'remove':
      remove(positional[0]);
      break;
    case 'update':
      await update(positional[0]);
      break;
    case 'ui':
      await ui(flags);
      break;
    default:
      error(`Unknown command: ${command || '(none)'}`);
      console.log('Usage: npx claude-packs <add|list|remove|update|ui> ...');
      process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    error(err.message);
    process.exitCode = 1;
  })
  .finally(() => closePrompt());
