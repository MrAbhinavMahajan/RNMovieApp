import {loadConfig} from '../config';
import {createContainer} from '../container';
import {jsonLogger} from '../log';
import {runPipeline} from './run';

// npm run pipeline -- [--limit 20] [--ids 9001,9004] [--force]
const args = process.argv.slice(2);
const valueOf = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const limit = valueOf('limit');
const ids = valueOf('ids');

const config = loadConfig();
const container = await createContainer(config, jsonLogger);
try {
  const summary = await runPipeline(
    {db: container.db, adapters: container.adapters, regions: config.regions, log: jsonLogger},
    {
      limit: limit === undefined ? undefined : Number(limit),
      ids: ids === undefined ? undefined : ids.split(',').map(Number).filter(Number.isInteger),
      force: args.includes('--force'),
    },
  );
  // The alerts of the users are checked against the new data.
  const fired = await container.atmosphere.runAlerts();
  process.stdout.write(`${JSON.stringify({...summary, alertsFired: fired.length}, null, 2)}\n`);
  process.exitCode = summary.failed.length > 0 ? 1 : 0;
} finally {
  await container.close();
}
