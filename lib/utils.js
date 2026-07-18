'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const PKG_ROOT = path.resolve(__dirname, '..');
const REGISTRY_PATH = path.join(PKG_ROOT, 'registry', 'index.json');

const PREFIX = '✦ claude-packs';

const supportsColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

function paint(code) {
  return (text) => (supportsColor ? `\x1b[${code}m${text}\x1b[0m` : text);
}

const color = {
  bold: paint('1'),
  dim: paint('2'),
  cyan: paint('36'),
  green: paint('32'),
  red: paint('31'),
  yellow: paint('33'),
  magenta: paint('35'),
  gray: paint('90'),
};

function info(message) {
  console.log(`${color.cyan(PREFIX)} ${message}`);
}

function success(message) {
  console.log(`${color.green('✓')} ${message}`);
}

function error(message) {
  console.error(`${color.red('✗')} ${message}`);
}

function warn(message) {
  console.log(`${color.yellow('!')} ${message}`);
}

function heading(message) {
  console.log(`\n${color.bold(color.magenta(message))}`);
}

function loadRegistry() {
  const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
  return JSON.parse(raw);
}

function resolveModule(registry, departmentSlug, moduleSlug) {
  if (departmentSlug === 'shared') {
    const mod = registry.shared[moduleSlug];
    if (!mod) return null;
    return { ...mod, department: 'shared', module: moduleSlug };
  }
  const dept = registry.departments[departmentSlug];
  if (!dept) return null;
  const mod = dept.modules[moduleSlug];
  if (!mod) return null;
  return { ...mod, department: departmentSlug, module: moduleSlug };
}

function resolveStack(registry, stackName) {
  const stack = (registry.stacks || {})[stackName];
  if (!stack) return null;
  return {
    ...stack,
    modules: stack.modules.map((entry) => {
      const [department, module] = entry.split('/');
      return { department, module };
    }),
  };
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function removeDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function claudeDir(cwd) {
  return path.join(cwd, '.claude');
}

function lockPath(cwd) {
  return path.join(claudeDir(cwd), 'claude-pack.lock.json');
}

function loadLock(cwd) {
  const file = lockPath(cwd);
  if (!fs.existsSync(file)) {
    return { version: '1.0.0', installed: [] };
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function saveLock(cwd, lock) {
  fs.mkdirSync(claudeDir(cwd), { recursive: true });
  fs.writeFileSync(lockPath(cwd), JSON.stringify(lock, null, 2) + '\n');
}

/**
 * Parses an npm-scoped-style module spec: "@department/module".
 * Returns null if it doesn't match the shape.
 */
function parseSpec(raw) {
  if (!raw || raw[0] !== '@') return null;
  const body = raw.slice(1);
  const slash = body.indexOf('/');
  if (slash === -1) return null;
  const department = body.slice(0, slash);
  const module = body.slice(slash + 1);
  if (!department || !module) return null;
  return { department, module };
}

// A plain rl.question() only captures one line per call — when stdin is a
// piped (non-TTY) stream, Node delivers every buffered line's 'line' event
// as soon as it arrives, and only the listener active at that instant gets
// it. Sequential question() calls made after an await lose lines 2+, and
// creating a *new* readline interface per question is worse still — once one
// interface has read bytes off the stream, a later interface never sees them.
// A single persistent 'line' listener backed by a queue, reused for every
// prompt in the process, avoids both problems.
let sharedPrompt = null;
let sharedRl = null;

function getPrompt() {
  if (sharedPrompt) return sharedPrompt;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const queue = [];
  const waiters = [];
  let closed = false;

  rl.on('line', (line) => {
    if (waiters.length) waiters.shift()(line);
    else queue.push(line);
  });
  rl.on('close', () => {
    closed = true;
    while (waiters.length) waiters.shift()(undefined);
  });

  sharedRl = rl;
  sharedPrompt = {
    ask(text) {
      process.stdout.write(text);
      return new Promise((resolve) => {
        if (queue.length) resolve(queue.shift());
        else if (closed) resolve(undefined);
        else waiters.push(resolve);
      });
    },
  };
  return sharedPrompt;
}

// Call once, at the end of a CLI invocation, so the process can exit —
// readline otherwise keeps stdin referenced and the event loop alive.
// No-op if no prompt was ever opened.
function closePrompt() {
  if (sharedRl) {
    sharedRl.close();
    sharedRl = null;
    sharedPrompt = null;
  }
}

async function confirm(question) {
  const answer = await getPrompt().ask(`${question} (y/N) `);
  return /^y(es)?$/i.test((answer || '').trim());
}

async function promptSelect(question, items, labelFn = (item) => item) {
  console.log(color.bold(question));
  items.forEach((item, i) => console.log(`  ${color.cyan(`${i + 1})`)} ${labelFn(item)}`));
  const answer = await getPrompt().ask('> ');
  const index = parseInt((answer || '').trim(), 10) - 1;
  if (Number.isNaN(index) || !items[index]) {
    throw new Error(`Invalid selection: ${answer}`);
  }
  return items[index];
}

module.exports = {
  PKG_ROOT,
  REGISTRY_PATH,
  color,
  info,
  success,
  error,
  warn,
  heading,
  loadRegistry,
  resolveModule,
  resolveStack,
  copyDir,
  removeDir,
  claudeDir,
  lockPath,
  loadLock,
  saveLock,
  confirm,
  parseSpec,
  closePrompt,
  promptSelect,
};
