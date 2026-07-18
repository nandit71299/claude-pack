'use strict';

const path = require('node:path');
const fs = require('node:fs');
const utils = require('./utils');

async function pickInteractively(registry) {
  const departmentEntries = Object.entries({
    ...registry.departments,
    shared: { label: 'Shared', modules: registry.shared },
  });

  const [deptSlug, dept] = await utils.promptSelect(
    'Select a department:',
    departmentEntries,
    ([slug, d]) => `@${slug} — ${d.label}`
  );

  const moduleEntries = Object.entries(dept.modules);
  const [modSlug] = await utils.promptSelect(
    `Select a module from @${deptSlug}:`,
    moduleEntries,
    ([slug, m]) => `${slug} — ${m.label}${m.deprecated ? ' [deprecated]' : ''}`
  );

  return { department: deptSlug, module: modSlug };
}

async function installPart(kind, srcFile, srcExtra, dest, label, overwrite) {
  if (fs.existsSync(dest)) {
    const shouldOverwrite = overwrite === undefined ? await utils.confirm('Module already installed. Overwrite?') : overwrite;
    if (!shouldOverwrite) {
      utils.info(`Skipped ${kind} install.`);
      return false;
    }
    utils.removeDir(dest);
  }
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(srcFile, path.join(dest, path.basename(srcFile)));
  if (fs.existsSync(srcExtra)) {
    utils.copyDir(srcExtra, path.join(dest, path.basename(srcExtra)));
  }
  utils.success(`Installed ${kind}: ${label}`);
  return true;
}

/**
 * Reports which parts of a module are already installed, without touching disk.
 * Lets a non-CLI caller (e.g. the UI server) decide whether to prompt for
 * overwrite before calling installModule with an explicit `overwrite` flag.
 */
function checkConflicts(departmentSlug, moduleSlug) {
  const cwd = process.cwd();
  const registry = utils.loadRegistry();
  const mod = utils.resolveModule(registry, departmentSlug, moduleSlug);
  if (!mod) return null;

  const srcBase = path.join(utils.PKG_ROOT, mod.path);
  const destDeptModule = path.join(departmentSlug, moduleSlug);

  const hasSkill = fs.existsSync(path.join(srcBase, 'SKILL.md'));
  const hasAgent = fs.existsSync(path.join(srcBase, 'AGENT.md'));
  const skillExists = hasSkill && fs.existsSync(path.join(utils.claudeDir(cwd), 'skills', destDeptModule));
  const agentExists = hasAgent && fs.existsSync(path.join(utils.claudeDir(cwd), 'agents', destDeptModule));

  return { skillExists, agentExists };
}

async function installModule(departmentSlug, moduleSlug, options = {}) {
  const cwd = process.cwd();
  const registry = utils.loadRegistry();
  const mod = utils.resolveModule(registry, departmentSlug, moduleSlug);

  if (!mod) {
    utils.error(`Module not found: @${departmentSlug}/${moduleSlug}`);
    process.exitCode = 1;
    return;
  }

  if (mod.deprecated) {
    utils.warn(`@${departmentSlug}/${moduleSlug} is deprecated.`);
  }

  const srcBase = path.join(utils.PKG_ROOT, mod.path);
  const destDeptModule = path.join(departmentSlug, moduleSlug);
  const installedTypes = [];

  const label = destDeptModule.split(path.sep).join('/');

  const skillSrc = path.join(srcBase, 'SKILL.md');
  if (fs.existsSync(skillSrc)) {
    const dest = path.join(utils.claudeDir(cwd), 'skills', destDeptModule);
    const installed = await installPart('skill', skillSrc, path.join(srcBase, 'scripts'), dest, label, options.overwrite);
    if (installed) installedTypes.push('skill');
  }

  const agentSrc = path.join(srcBase, 'AGENT.md');
  if (fs.existsSync(agentSrc)) {
    const dest = path.join(utils.claudeDir(cwd), 'agents', destDeptModule);
    const installed = await installPart('agent', agentSrc, path.join(srcBase, 'tools'), dest, label, options.overwrite);
    if (installed) installedTypes.push('agent');
  }

  if (!installedTypes.length) {
    utils.error('Nothing to install — this module has no SKILL.md or AGENT.md.');
    process.exitCode = 1;
    return;
  }

  const lock = utils.loadLock(cwd);
  const record = {
    department: departmentSlug,
    module: moduleSlug,
    type: installedTypes.length === 2 ? 'both' : installedTypes[0],
    installedAt: new Date().toISOString(),
  };
  lock.installed = lock.installed.filter(
    (entry) => !(entry.department === departmentSlug && entry.module === moduleSlug)
  );
  lock.installed.push(record);
  utils.saveLock(cwd, lock);
}

/**
 * Reports conflicts for every module a stack bundles, without touching disk.
 * Mirrors checkConflicts but across the whole stack, so a non-CLI caller can
 * decide upfront whether any part of the stack needs an overwrite confirmation.
 */
function checkStackConflicts(stackName) {
  const registry = utils.loadRegistry();
  const stack = utils.resolveStack(registry, stackName);
  if (!stack) return null;

  return stack.modules.map(({ department, module }) => ({
    department,
    module,
    ...checkConflicts(department, module),
  }));
}

async function installStack(stackName, options = {}) {
  const registry = utils.loadRegistry();
  const stack = utils.resolveStack(registry, stackName);

  if (!stack) {
    utils.error(`Unknown stack: ${stackName}`);
    process.exitCode = 1;
    return;
  }

  utils.info(`Installing stack "${stackName}": ${stack.modules.map((m) => `${m.department}/${m.module}`).join(', ')}`);
  for (const { department, module } of stack.modules) {
    await installModule(department, module, options);
  }
}

async function add(specArg, options = {}) {
  if (options.stack) {
    await installStack(options.stack);
    return;
  }

  if (!specArg) {
    const registry = utils.loadRegistry();
    const picked = await pickInteractively(registry);
    await installModule(picked.department, picked.module);
    return;
  }

  const spec = utils.parseSpec(specArg);
  if (!spec) {
    utils.error('Usage: npx claude-packs add @<department>/<module> OR npx claude-packs add --stack <name>');
    process.exitCode = 1;
    return;
  }

  await installModule(spec.department, spec.module);
}

module.exports = add;
module.exports.installModule = installModule;
module.exports.checkConflicts = checkConflicts;
module.exports.installStack = installStack;
module.exports.checkStackConflicts = checkStackConflicts;
