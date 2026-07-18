'use strict';

const path = require('node:path');
const utils = require('./utils');

function remove(specArg) {
  const cwd = process.cwd();
  const spec = utils.parseSpec(specArg);

  if (!spec) {
    utils.error('Usage: npx claude-packs remove @<department>/<module>');
    process.exitCode = 1;
    return;
  }

  const { department: departmentSlug, module: moduleArg } = spec;

  const lock = utils.loadLock(cwd);
  const record = lock.installed.find(
    (entry) => entry.department === departmentSlug && entry.module === moduleArg
  );

  if (!record) {
    utils.error(`Module not installed: @${departmentSlug}/${moduleArg}`);
    process.exitCode = 1;
    return;
  }

  const destDeptModule = path.join(departmentSlug, moduleArg);
  const skillDir = path.join(utils.claudeDir(cwd), 'skills', destDeptModule);
  const agentDir = path.join(utils.claudeDir(cwd), 'agents', destDeptModule);

  utils.removeDir(skillDir);
  utils.removeDir(agentDir);

  lock.installed = lock.installed.filter(
    (entry) => !(entry.department === departmentSlug && entry.module === moduleArg)
  );
  utils.saveLock(cwd, lock);

  utils.success(`Removed @${departmentSlug}/${moduleArg}`);
}

module.exports = remove;
