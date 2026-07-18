'use strict';

const utils = require('./utils');
const { installModule } = require('./add');

async function update(specArg) {
  const cwd = process.cwd();
  const lock = utils.loadLock(cwd);

  if (!lock.installed.length) {
    utils.info('No modules installed in this project.');
    return;
  }

  let targets = lock.installed;
  if (specArg) {
    const spec = utils.parseSpec(specArg);
    if (!spec) {
      utils.error('Usage: npx claude-packs update [@<department>/<module>]');
      process.exitCode = 1;
      return;
    }
    targets = lock.installed.filter(
      (entry) => entry.department === spec.department && entry.module === spec.module
    );
    if (!targets.length) {
      utils.error(`Module not installed: @${spec.department}/${spec.module}`);
      process.exitCode = 1;
      return;
    }
  }

  for (const entry of targets) {
    await installModule(entry.department, entry.module);
  }
}

module.exports = update;
