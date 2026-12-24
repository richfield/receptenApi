/* global require, global, process */
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const axios = require('axios');
const parser = require('html-recipe-parser');
const recipeService = require('../dist/services/recipeService');
const router = require('../dist/routes/scrapeRoutes').default;

const handler = router.stack.find(layer => layer.route?.path === '/').route.stack[0].handle;
const url = 'https://www.jumbo.com/recepten/example';
const originalSetTimeout = global.setTimeout;
const originalClearTimeout = global.clearTimeout;
let timeoutHandle;
let timeoutCleared;
let fallbackCalls;

global.setTimeout = (callback, delay, ...args) => {
    const handle = originalSetTimeout(callback, delay === 30000 ? 1 : delay, ...args);
    if (delay === 30000) timeoutHandle = handle;
    return handle;
};
global.clearTimeout = handle => {
    if (handle === timeoutHandle) timeoutCleared = true;
    return originalClearTimeout(handle);
};
recipeService.saveRecipe = async recipe => recipe;
axios.get = async () => {
    fallbackCalls++;
    return { data: '<script type="application/ld+json">{"@type":"Recipe","name":"Fallback recipe","recipeIngredient":["apple"],"recipeInstructions":[{"@type":"HowToStep","text":"Mix"}]}</script>' };
};

async function scrape() {
    let response;
    let status = 200;
    await handler({ query: { url } }, {
        status(code) { status = code; return this; },
        json(body) { response = body; },
    });
    assert.equal(status, 200);
    assert.equal(timeoutCleared, true);
    return response;
}

async function main() {
    try {
        timeoutCleared = false;
        fallbackCalls = 0;
        parser.parseURL = () => new Promise(() => {});
        const fallback = await scrape();
        assert.equal(fallback.name, 'Fallback recipe');
        assert.equal(fallbackCalls, 1);
        assert.deepEqual(fallback.recipeInstructions.map(step => step.text), ['Mix']);

        timeoutCleared = false;
        fallbackCalls = 0;
        parser.parseURL = async () => ({ name: 'Parsed recipe', instructions: ['Mix'] });
        const parsed = await scrape();
        assert.equal(parsed.name, 'Parsed recipe');
        assert.equal(fallbackCalls, 0);
    } finally {
        global.setTimeout = originalSetTimeout;
        global.clearTimeout = originalClearTimeout;
    }
}

main().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exitCode = 1;
});
