import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE = process.env.EMBER_BASE_URL || 'http://127.0.0.1:1420';
const DEMO1 = BASE + '/demo/index.html';
const DEMO2 = BASE + '/demo/second.html';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function startServer() {
  if (process.env.EMBER_BASE_URL) return null;
  const bin = path.join(ROOT, 'node_modules', '.bin', 'vite');
  const child = spawn(bin, ['--host', '127.0.0.1', '--port', '1420', '--strictPort', '--logLevel', 'warn'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });
  const deadline = Date.now() + 30000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(BASE + '/demo/index.html');
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      /* retry */
    }
    await sleep(250);
  }
  if (!ready) {
    child.kill('SIGTERM');
    throw new Error('Vite 开发服务器启动超时:\n' + log);
  }
  return child;
}

async function main() {
  const server = await startServer();
  let browser;
  const consoleErrors = [];
  const pageErrors = [];
  const results = [];

  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.6,
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });
    await context.addInitScript(() => {
      window.isTauri = true;
      const calls = [];
      window.__emberBridgeCalls = calls;
      const emit = (ev) => {
        if (typeof window.__emberNativeEvent === 'function') {
          window.__emberNativeEvent(JSON.stringify(ev));
        }
      };
      window.__emberBridgeEmit = emit;
      window.EmberNative = {
        createTab(tabId, url, x, y, width, height) {
          calls.push({ method: 'createTab', tabId, url, x, y, width, height });
          emit({ type: 'load-start', tabId, url });
          emit({ type: 'title', tabId, title: 'Ember 测试页' });
          emit({ type: 'load-end', tabId, url });
        },
        activate(tabId, x, y, width, height, focus) {
          calls.push({ method: 'activate', tabId, x, y, width, height, focus });
        },
        focusMain() {
          calls.push({ method: 'focusMain' });
        },
        setBounds(tabId, x, y, width, height) {
          calls.push({ method: 'setBounds', tabId, x, y, width, height });
        },
        navigate(tabId, url) {
          calls.push({ method: 'navigate', tabId, url });
        },
        goBack(tabId) {
          calls.push({ method: 'goBack', tabId });
        },
        goForward(tabId) {
          calls.push({ method: 'goForward', tabId });
        },
        reload(tabId) {
          calls.push({ method: 'reload', tabId });
        },
        stop(tabId) {
          calls.push({ method: 'stop', tabId });
        },
        setZoom(tabId, factor) {
          calls.push({ method: 'setZoom', tabId, factor });
        },
        find(tabId, query, forward) {
          calls.push({ method: 'find', tabId, query, forward });
        },
        closeTab(tabId) {
          calls.push({ method: 'closeTab', tabId });
        },
        openDevtools(tabId) {
          calls.push({ method: 'openDevtools', tabId });
        },
        runtimeInfo() {
          calls.push({ method: 'runtimeInfo' });
          return JSON.stringify({
            engine: 'Android System WebView',
            version: '131.0.6778.200',
            platform: 'android',
            arch: 'arm64-v8a',
            appVersion: '0.1.0',
            downloadsDir: '系统下载目录/Ember',
            webviewMulti: false,
          });
        },
      };
    });

    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err && err.stack ? err.stack : err)));

    const omnibox = () => page.getByRole('combobox', { name: '地址栏与搜索栏' });
    const view = () => page.locator('.view-surface');
    const calls = () => page.evaluate(() => window.__emberBridgeCalls || []);
    const emit = (ev) => page.evaluate((payload) => window.__emberBridgeEmit(payload), ev);
    const waitCall = async (predicate, timeout = 8000) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const list = await calls();
        if (list.some(predicate)) return list;
        await sleep(100);
      }
      throw new Error('等待原生桥调用超时: ' + predicate.toString());
    };
    const navigateViaOmnibox = async (url) => {
      await omnibox().click();
      await omnibox().fill(url);
      await page.keyboard.press('Enter');
    };

    const step = async (name, fn) => {
      const started = Date.now();
      try {
        await fn();
        results.push({ name, ok: true });
        console.log('  ✓ ' + name + ' (' + (Date.now() - started) + 'ms)');
      } catch (err) {
        results.push({ name, ok: false });
        console.log('  ✗ ' + name + ' — ' + (err && err.message ? err.message : String(err)));
        throw err;
      }
    };

    console.log('Ember Android 原生桥接冒烟 · ' + BASE);

    await step('01 Android 外壳布局：平台标记、隐藏桌面标题栏、默认折叠侧栏', async () => {
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.newtab-surface', { timeout: 15000 });
      assert.equal(await page.evaluate(() => document.documentElement.dataset.platform), 'android');
      assert.equal(await page.locator('.ember-titlebar').evaluate((el) => getComputedStyle(el).display), 'none');
      assert.equal(await page.locator('.ember-sidebar').evaluate((el) => el.getBoundingClientRect().width), 0);
      assert.ok(await page.locator('.ember-safe-area').count() > 0);
      assert.equal(await page.locator('iframe').count(), 0, '有原生桥时不应回退 iframe 预览');
    });

    await step('02 地址栏导航通过原生桥创建标签并回传加载事件', async () => {
      await navigateViaOmnibox(DEMO1);
      const list = await waitCall((c) => c.method === 'createTab');
      const created = list.find((c) => c.method === 'createTab');
      assert.equal(created.url, DEMO1);
      assert.ok(Number.isInteger(created.x) && created.x >= 0, 'x 应为视口内整数坐标');
      assert.ok(Number.isInteger(created.y) && created.y >= 0, 'y 应为视口内整数坐标');
      assert.ok(created.width > 100 && created.height > 100, '内容区尺寸应有效');
      const activated = await waitCall((c) => c.method === 'activate' && c.tabId === created.tabId);
      const act = activated.filter((c) => c.method === 'activate' && c.tabId === created.tabId).pop();
      assert.equal(act.focus, true);
      await page.waitForFunction(() => document.title === 'Ember 测试页 — Ember', null, { timeout: 8000 });
      assert.equal(await page.locator('iframe').count(), 0, '原生模式不应渲染 iframe');
      await page.waitForFunction(
        (url) => {
          try {
            const list = JSON.parse(localStorage.getItem('ember.history.v1') || '[]');
            return Array.isArray(list) && list.some((h) => h.url === url && h.title === 'Ember 测试页');
          } catch {
            return false;
          }
        },
        DEMO1,
        { timeout: 8000 },
      );
      await page.evaluate((id) => {
        window.__tabId = id;
      }, created.tabId);
    });

    await step('03 刷新与二次导航走同标签页的桥接方法', async () => {
      const tabId = await page.evaluate(() => window.__tabId);
      await page.getByRole('button', { name: '刷新', exact: true }).click();
      await waitCall((c) => c.method === 'reload' && c.tabId === tabId);
      await emit({ type: 'load-start', tabId, url: DEMO1 });
      await emit({ type: 'load-end', tabId, url: DEMO1 });
      await navigateViaOmnibox(DEMO2);
      await waitCall((c) => c.method === 'navigate' && c.url === DEMO2);
      await emit({ type: 'load-start', tabId, url: DEMO2 });
      await emit({ type: 'url-changed', tabId, url: DEMO2 });
      await emit({ type: 'title', tabId, title: '第二页 · Ember Demo' });
      await emit({ type: 'load-end', tabId, url: DEMO2 });
      await page.waitForFunction(() => document.title === '第二页 · Ember Demo — Ember', null, { timeout: 8000 });
      const list = await calls();
      assert.equal(list.filter((c) => c.method === 'createTab').length, 1, '同一标签页不应重复创建原生 WebView');
    });

    await step('04 浮层打开时隐藏原生网页、关闭后恢复', async () => {
      await page.getByRole('button', { name: '命令面板', exact: true }).click();
      await page.getByRole('option').first().waitFor({ timeout: 5000 });
      const hiddenList = await waitCall((c) => c.method === 'activate' && c.tabId === null);
      assert.ok(hiddenList.some((c) => c.method === 'activate' && c.tabId === null));
      const tabId = await page.evaluate(() => window.__tabId);
      const beforeCount = (await calls()).length;
      await page.keyboard.press('Escape');
      const deadline = Date.now() + 8000;
      let resumed = null;
      while (Date.now() < deadline) {
        const list = await calls();
        if (list.length > beforeCount) {
          resumed = list.slice(beforeCount).reverse().find((c) => c.method === 'activate' && c.tabId === tabId);
          if (resumed) break;
        }
        await sleep(100);
      }
      assert.ok(resumed, '关闭浮层后应重新激活当前标签页');
      assert.equal(resumed.focus, true, '关闭浮层后应把焦点交还给网页视图');
    });

    await step('05 下载事件与下载管理页渲染', async () => {
      await page.locator('.ember-toolbar').getByRole('button', { name: '下载', exact: true }).click();
      await view().getByRole('heading', { name: '下载', exact: true }).waitFor({ timeout: 8000 });
      await waitCall((c) => c.method === 'activate' && c.tabId === null);
      await emit({
        type: 'download',
        tabId: 'download',
        download: {
          id: 'dl-test-1',
          url: BASE + '/demo/ember-test-download.txt',
          filename: 'ember-test-download.txt',
          path: '/storage/emulated/0/Download/Ember/ember-test-download.txt',
          state: 'started',
          success: true,
        },
      });
      await emit({
        type: 'download',
        tabId: 'download',
        download: {
          id: 'dl-test-1',
          url: BASE + '/demo/ember-test-download.txt',
          filename: 'ember-test-download.txt',
          path: '/storage/emulated/0/Download/Ember/ember-test-download.txt',
          state: 'finished',
          success: true,
          sizeBytes: 46233,
        },
      });
      await view().getByText('ember-test-download.txt', { exact: true }).waitFor({ timeout: 5000 });
      await view().getByText('45.1 KB', { exact: true }).waitFor({ timeout: 5000 });
    });

    await step('06 设置页读取 Android 运行时信息', async () => {
      await page.locator('.ember-rail').getByRole('button', { name: '设置', exact: true }).click();
      await view().getByRole('heading', { name: '设置', exact: true }).waitFor({ timeout: 8000 });
      await view().getByText('Android System WebView · 131.0.6778.200', { exact: true }).waitFor({ timeout: 5000 });
      await view().getByText('android / arm64-v8a', { exact: true }).waitFor({ timeout: 5000 });
      await view().getByText('系统下载目录/Ember', { exact: true }).waitFor({ timeout: 5000 });
      const list = await calls();
      assert.ok(list.some((c) => c.method === 'runtimeInfo'));
      assert.ok(!list.some((c) => c.method === 'openDevtools'));
    });

    await step('07 无控制台错误与页面异常', async () => {
      assert.deepEqual(pageErrors, [], '页面异常: ' + pageErrors.join('; '));
      assert.deepEqual(consoleErrors, [], '控制台错误: ' + consoleErrors.join('; '));
    });

    console.log('\nAndroid 原生桥接冒烟：' + results.filter((r) => r.ok).length + '/' + results.length + ' 通过');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
