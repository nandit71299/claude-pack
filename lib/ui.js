'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { exec } = require('node:child_process');

const utils = require('./utils');
const add = require('./add');
const remove = require('./remove');

const ASSETS_DIR = path.join(__dirname, 'ui-assets');

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

/**
 * Calls a lib/ command function that reports failure via process.exitCode
 * instead of throwing (the CLI convention), and turns that into a normal
 * return value — the ui server keeps running regardless of one request's
 * outcome, so an unrelated exitCode must never leak past this call.
 */
async function runCommand(fn) {
  const before = process.exitCode;
  process.exitCode = 0;
  await fn();
  const failed = Boolean(process.exitCode);
  process.exitCode = before;
  return !failed;
}

function getState() {
  const cwd = process.cwd();
  const registry = utils.loadRegistry();
  const lock = utils.loadLock(cwd);
  return { registry, installed: lock.installed, cwd };
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/state') {
    sendJson(res, 200, getState());
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/install') {
    const body = await readJsonBody(req);
    const { department, module: moduleSlug, overwrite } = body;
    if (!department || !moduleSlug) {
      sendJson(res, 400, { error: 'department and module are required' });
      return;
    }

    const conflicts = add.checkConflicts(department, moduleSlug);
    if (!conflicts) {
      sendJson(res, 404, { error: `Module not found: @${department}/${moduleSlug}` });
      return;
    }

    if ((conflicts.skillExists || conflicts.agentExists) && overwrite !== true) {
      sendJson(res, 409, { conflicts });
      return;
    }

    const ok = await runCommand(() => add.installModule(department, moduleSlug, { overwrite: true }));
    if (!ok) {
      sendJson(res, 400, { error: `Could not install @${department}/${moduleSlug}` });
      return;
    }
    sendJson(res, 200, getState());
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/install-stack') {
    const body = await readJsonBody(req);
    const { stack, overwrite } = body;
    if (!stack) {
      sendJson(res, 400, { error: 'stack is required' });
      return;
    }

    const conflicts = add.checkStackConflicts(stack);
    if (!conflicts) {
      sendJson(res, 404, { error: `Unknown stack: ${stack}` });
      return;
    }

    const hasConflicts = conflicts.some((c) => c.skillExists || c.agentExists);
    if (hasConflicts && overwrite !== true) {
      sendJson(res, 409, { conflicts });
      return;
    }

    const ok = await runCommand(() => add.installStack(stack, { overwrite: true }));
    if (!ok) {
      sendJson(res, 400, { error: `Could not install stack: ${stack}` });
      return;
    }
    sendJson(res, 200, getState());
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/remove') {
    const body = await readJsonBody(req);
    const { department, module: moduleSlug } = body;
    if (!department || !moduleSlug) {
      sendJson(res, 400, { error: 'department and module are required' });
      return;
    }

    const ok = await runCommand(() => remove(`@${department}/${moduleSlug}`));
    if (!ok) {
      sendJson(res, 400, { error: `Could not remove @${department}/${moduleSlug}` });
      return;
    }
    sendJson(res, 200, getState());
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

function serveIndex(res) {
  const file = path.join(ASSETS_DIR, 'index.html');
  fs.readFile(file, 'utf8', (err, html) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Failed to load UI assets.');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });
}

function openBrowser(url) {
  const platform = process.platform;
  const cmd = platform === 'darwin' ? 'open' : platform === 'win32' ? 'start' : 'xdg-open';
  exec(`${cmd} ${url}`, () => {});
}

async function ui(options = {}) {
  const requestedPort = options.port ? Number(options.port) : 0;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname.startsWith('/api/')) {
      handleApi(req, res, url).catch((err) => {
        sendJson(res, 500, { error: err.message });
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/') {
      serveIndex(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, '127.0.0.1', resolve);
  });

  const { port } = server.address();
  const url = `http://127.0.0.1:${port}`;

  utils.info(`Dashboard running at ${utils.color.bold(url)}`);
  utils.info('Press Ctrl+C to stop.');
  openBrowser(url);

  await new Promise(() => {});
}

module.exports = ui;
