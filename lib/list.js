'use strict';

const utils = require('./utils');
const { color } = utils;

function list(departmentArg, options = {}) {
  const cwd = process.cwd();

  if (options.installed) {
    const lock = utils.loadLock(cwd);
    if (!lock.installed.length) {
      utils.info('No modules installed in this project.');
      return;
    }
    utils.heading('Installed modules');
    for (const entry of lock.installed) {
      const name = color.cyan(`@${entry.department} ${entry.module}`);
      const meta = color.gray(`(${entry.type})`);
      console.log(`  ${color.green('●')} ${name}  ${meta}`);
    }
    console.log('');
    return;
  }

  const registry = utils.loadRegistry();

  if (options.stacks) {
    const stacks = registry.stacks || {};
    utils.heading('Available stacks');
    const nameWidth = Math.max(...Object.keys(stacks).map((name) => name.length), 0);
    for (const [name, stack] of Object.entries(stacks)) {
      const padded = name.padEnd(nameWidth);
      console.log(`  ${color.cyan(padded)}  ${stack.label}  ${color.gray(`(${stack.modules.join(', ')})`)}`);
    }
    console.log('');
    return;
  }

  const departmentSlug = departmentArg ? departmentArg.replace(/^@/, '') : null;

  const departmentEntries = { ...registry.departments, shared: { label: 'Shared', modules: registry.shared } };

  if (departmentSlug) {
    const dept = departmentEntries[departmentSlug];
    if (!dept) {
      utils.error(`Unknown department: @${departmentSlug}`);
      process.exitCode = 1;
      return;
    }
    printDepartment(departmentSlug, dept);
    console.log('');
    return;
  }

  for (const [slug, dept] of Object.entries(departmentEntries)) {
    printDepartment(slug, dept);
  }
  console.log('');
}

function printDepartment(slug, dept) {
  utils.heading(`@${slug} — ${dept.label}`);
  const modEntries = Object.entries(dept.modules);
  const nameWidth = Math.max(...modEntries.map(([modSlug]) => modSlug.length), 0);

  for (const [modSlug, mod] of modEntries) {
    const padded = modSlug.padEnd(nameWidth);
    const deprecatedTag = mod.deprecated ? ` ${color.yellow('[deprecated]')}` : '';
    const tags = mod.tags && mod.tags.length ? color.gray(`(${mod.tags.join(', ')})`) : '';
    console.log(`  ${color.cyan(padded)}  ${mod.label}${deprecatedTag}  ${tags}`);
  }
}

module.exports = list;
