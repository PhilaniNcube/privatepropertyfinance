import * as migration_20261213_094744 from './20261213_094744';
import * as migration_20261216_144147 from './20261216_144147';

export const migrations = [
  {
    up: migration_20261213_094744.up,
    down: migration_20261213_094744.down,
    name: '20261213_094744',
  },
  {
    up: migration_20261216_144147.up,
    down: migration_20261216_144147.down,
    name: '20261216_144147'
  },
];
