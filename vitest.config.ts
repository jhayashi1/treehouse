import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        // The database tests use Node's built-in SQLite, which Node 22 keeps behind a flag.
        // Electron's own Node does not need it.
        execArgv   : ['--experimental-sqlite', '--no-warnings=ExperimentalWarning'],
        include    : ['test/**/*.test.ts'],
    },
});
