import type {Plugin} from 'vite';

import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, {reactCompilerPreset} from '@vitejs/plugin-react';
import {defineConfig} from 'electron-vite';
import {resolve} from 'node:path';

// The built page may only load what ships with the app. Styles are allowed inline because
// the charts and animations set them that way, and item icons arrive as data URLs. The
// dev server is left alone: hot reloading needs inline scripts and a websocket.
const CONTENT_SECURITY_POLICY = [
    'default-src \'self\'',
    'img-src \'self\' data:',
    'style-src \'self\' \'unsafe-inline\'',
].join('; ');

const contentSecurityPolicy = (): Plugin => ({
    apply             : 'build',
    name              : 'content-security-policy',
    transformIndexHtml: () => [{
        attrs   : {content: CONTENT_SECURITY_POLICY, 'http-equiv': 'Content-Security-Policy'},
        injectTo: 'head-prepend',
        tag     : 'meta',
    }],
});

export default defineConfig({
    main: {
        build: {
            rolldownOptions: {
                // The reader runs as its own process, so it is built as a second entry.
                input: {
                    index : 'src/main/index.ts',
                    reader: 'src/reader/index.ts',
                },
            },
        },
    },
    // A sandboxed preload script has to be CommonJS even though the package is ESM.
    preload: {
        build: {
            rolldownOptions: {
                output: {
                    format: 'cjs',
                },
            },
        },
    },
    renderer: {
        plugins: [
            react(),
            babel({presets: [reactCompilerPreset()]}),
            tailwindcss(),
            contentSecurityPolicy(),
        ],
        resolve: {
            alias: {
                '@': resolve(import.meta.dirname, 'src/renderer'),
            },
        },
    },
});
