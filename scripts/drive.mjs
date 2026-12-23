// Launches the built app once and runs a list of steps against its window, for checking
// the parts that only exist inside Electron. This opens the app's window on the desktop;
// for a look at the screens alone, `bun run shots` needs no window.
// Build first, then: node scripts/drive.mjs "ss runs; goto /items; ss items"
// A step that fails is reported and the rest still run. The app is always closed at the end.
import {mkdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {_electron as electron} from 'playwright-core';

const CLOSE_TIMEOUT_MS = 5000;

const appDir = resolve(import.meta.dirname, '..');
const shotDir = process.env.SCREENSHOT_DIR ?? join(appDir, 'out', 'shots');
mkdirSync(shotDir, {recursive: true});

// ELECTRON_OVERRIDE_DIST_PATH is Electron's own switch for running a runtime kept elsewhere.
const distDir = process.env.ELECTRON_OVERRIDE_DIST_PATH ?? join(appDir, 'node_modules', 'electron', 'dist');

const app = await electron.launch({
    args          : [appDir],
    cwd           : appDir,
    executablePath: join(distDir, 'electron.exe'),
    timeout       : 30_000,
});

// What the main process and the reader process print.
const processOutput = [];
for (const stream of [app.process().stdout, app.process().stderr]) {
    stream?.on('data', (chunk) => {
        processOutput.push(String(chunk));
    });
}

const drive = async () => {
    console.log(`user data: ${await app.evaluate(({app: electronApp}) => electronApp.getPath('userData'))}`);
    const page = await app.firstWindow({timeout: 20_000});

    const problems = [];
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(message.text());
        }
    });
    page.on('pageerror', (error) => {
        problems.push(String(error));
    });
    await page.waitForSelector('#root > *', {timeout: 15_000});

    const commands = {
        click: async (selector) => {
            await page.locator(selector).first().click();
        },
        'click-text': async (text) => {
            await page.getByText(text, {exact: true}).first().click();
        },
        eval: async (expression) => {
            console.log(JSON.stringify(await page.evaluate(expression)));
        },
        goto: async (route) => {
            await page.evaluate((hash) => {
                window.location.hash = hash;
            }, route);
        },
        hover: async (selector) => {
            await page.locator(selector).first().hover();
        },
        press: async (key) => {
            await page.keyboard.press(key);
        },
        sleep: async (ms) => {
            await new Promise((done) => {
                setTimeout(done, Number(ms));
            });
        },
        ss: async (name) => {
            const file = join(shotDir, `${name}.png`);
            await page.screenshot({path: file});
            console.log(`screenshot: ${file}`);
        },
        text: async (selector) => {
            console.log(await page.locator(selector || 'body').first().innerText());
        },
        type: async (text) => {
            await page.keyboard.type(text);
        },
        wait: async (selector) => {
            await page.waitForSelector(selector, {timeout: 10_000});
        },
    };

    const steps = (process.argv[2] ?? 'ss app').split(';').map((step) => step.trim()).filter(Boolean);
    for (const step of steps) {
        const [name, ...rest] = step.split(' ');
        const command = commands[name];
        if (command) {
            // One step at a time, in order: each depends on the screen the last one left.

            await command(rest.join(' ')).catch((error) => {
                console.log(`step failed: ${step}\n  ${String(error).split('\n')[0]}`);
            });
        } else {
            console.log(`unknown step: ${name}. Steps: ${Object.keys(commands).join(', ')}`);
        }
    }
    console.log(problems.length > 0 ? `page errors:\n${problems.join('\n')}` : 'no page errors');
};

await drive()
    .catch((error) => {
        console.log(`the app could not be driven: ${String(error).split('\n')[0]}`);
    })
    .finally(async () => {
        const closed = await Promise.race([
            app.close().then(() => true),
            new Promise((done) => {
                setTimeout(done, CLOSE_TIMEOUT_MS, false);
            }),
        ]);
        if (!closed) {
            app.process().kill();
        }
        const output = processOutput.join('').trim();
        console.log(output ? `app output:\n${output}` : 'the app printed nothing');
    });
