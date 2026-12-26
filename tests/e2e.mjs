import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots');
mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.EMBER_BASE_URL || 'http://127.0.0.1:1420';
const DEMO1 = BASE + '/demo/index.html';
const DEMO2 = BASE + '/demo/second.html';
const ARTICLE = BASE + '/demo/article.html';
const PRIVATE_URL = DEMO2 + '?private=1';

const shot = (name) => path.join(SHOTS, name);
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
  let page;
  const consoleErrors = [];
  const pageErrors = [];
  const requests = [];
  const badResponses = [];
  const results = [];

  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
    page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err && err.stack ? err.stack : err)));
    page.on('response', (res) => {
      if (res.status() >= 400) badResponses.push(res.status() + ' ' + res.url());
    });
    page.on('request', (req) => {
      if (req.url().startsWith('http')) requests.push(req.url());
    });

    const omnibox = () => page.getByRole('combobox', { name: '地址栏与搜索栏' });
    const view = () => page.locator('.view-surface');

    const waitIframeUrl = async (expected, timeout = 12000) => {
      await page.waitForFunction(
        (url) => {
          const iframe = document.querySelector('iframe');
          return Boolean(iframe && iframe.getAttribute('src') === url);
        },
        expected,
        { timeout },
      );
      await page.waitForFunction(
        (url) => {
          const iframe = document.querySelector('iframe');
          if (!iframe) return false;
          try {
            if (iframe.getAttribute('src') !== url) return false;
            const doc = iframe.contentDocument;
            return Boolean(doc && doc.readyState === 'complete' && doc.title && doc.body && doc.body.innerText.length > 0);
          } catch {
            return false;
          }
        },
        expected,
        { timeout },
      );
    };

    const waitHistoryPersisted = async (url, timeout = 8000) => {
      await page.waitForFunction(
        (expected) => {
          try {
            const list = JSON.parse(localStorage.getItem('ember.history.v1') || '[]');
            return Array.isArray(list) && list.some((h) => h.url === expected);
          } catch {
            return false;
          }
        },
        url,
        { timeout },
      );
    };

    const getStored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

    const navigateViaOmnibox = async (url) => {
      await omnibox().click();
      await omnibox().fill(url);
      await page.keyboard.press('Enter');
    };

    // Bring keyboard focus back into the outer UI document (browser preview hosts pages in an iframe).
    const focusChrome = async () => {
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.mouse.click(360, 18);
    };

    // 截图前等待入场动画结束，避免记录半透明中间帧
    const snap = async (name, wait = 700) => {
      await sleep(wait);
      await page.screenshot({ path: shot(name) });
    };

    const step = async (name, fn) => {
      const started = Date.now();
      try {
        await fn();
        results.push({ name, ok: true, ms: Date.now() - started });
        console.log('  ✓ ' + name + ' (' + (Date.now() - started) + 'ms)');
      } catch (err) {
        results.push({ name, ok: false, error: err, ms: Date.now() - started });
        console.log('  ✗ ' + name + ' — ' + (err && err.message ? err.message : String(err)));
        await page.screenshot({ path: shot('failure.png') }).catch(() => {});
        throw err;
      }
    };

    console.log('Ember 浏览器预览 E2E · ' + BASE);

    /* ------------------------------------------------------------------ */
    await step('01 起始页与工作区栏渲染', async () => {
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.newtab-surface', { timeout: 15000 });
      assert.equal(await page.title(), '日常 · 新建标签页 — Ember');
      await page.getByText('起始页', { exact: false }).first().waitFor();
      assert.equal(await page.getByRole('button', { name: '日常', exact: true }).count(), 1, '默认工作区「日常」应存在于工作区栏');
      const shortcutTiles = await page.locator('.newtab-surface [role="button"][title]').count();
      assert.equal(shortcutTiles, 8, '起始页应有 8 个默认快捷访问');
      await snap('01-newtab.png');
    });

    /* ------------------------------------------------------------------ */
    await step('02 地址栏本地建议只在本机生成并可导航', async () => {
      await omnibox().click();
      await omnibox().fill('hello ember search');
      await page.getByRole('listbox', { name: '地址栏建议' }).waitFor();
      await page.getByText('建议仅在本机生成').waitFor();
      const optionCount = await page.getByRole('listbox', { name: '地址栏建议' }).getByRole('option').count();
      assert.ok(optionCount >= 1, '应至少有搜索建议');
      assert.ok(!requests.some((u) => /(bing|duckduckgo|google|brave|baidu)\.com/.test(u)), '本地建议阶段不应请求搜索引擎');

      await omnibox().fill('example.com/path');
      await page.getByRole('listbox', { name: '地址栏建议' }).getByRole('option').filter({ hasText: '访问网址' }).waitFor();

      await omnibox().fill(DEMO1);
      await page.getByRole('listbox', { name: '地址栏建议' }).getByRole('option').filter({ hasText: '访问网址' }).waitFor();
      await page.keyboard.press('Enter');
      await waitIframeUrl(DEMO1);
      await page.getByText('Ember 测试页', { exact: true }).first().waitFor({ timeout: 10000 });
      await waitHistoryPersisted(DEMO1);
      assert.equal(await page.getByRole('button', { name: '后退', exact: true }).isDisabled(), true, '首次导航后后退按钮应禁用');
      await snap('02-browser-demo.png');
    });

    /* ------------------------------------------------------------------ */
    await step('03 标签内跳转与前进 / 后退', async () => {
      const frame = page.frameLocator('iframe[src*="/demo/index.html"]').first();
      await frame.locator('#to-second').click();
      await waitIframeUrl(DEMO2);
      await page.getByText('第二页 · Ember Demo', { exact: true }).first().waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: '后退', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: '后退', exact: true }).isDisabled(), false);
      assert.equal(await page.getByRole('button', { name: '前进', exact: true }).isDisabled(), true, '到第二页后前进按钮应禁用');

      await page.getByRole('button', { name: '后退', exact: true }).click();
      await waitIframeUrl(DEMO1);
      await page.getByText('Ember 测试页', { exact: true }).first().waitFor({ timeout: 10000 });

      await page.getByRole('button', { name: '前进', exact: true }).click();
      await waitIframeUrl(DEMO2);
      await page.getByText('第二页 · Ember Demo', { exact: true }).first().waitFor({ timeout: 10000 });
    });

    /* ------------------------------------------------------------------ */
    await step('04 页面收藏与书签视图', async () => {
      await navigateViaOmnibox(ARTICLE);
      await waitIframeUrl(ARTICLE);
      await page.getByText('长文页面 · Ember Demo', { exact: true }).first().waitFor({ timeout: 10000 });
      await focusChrome();
      await page.keyboard.press('Control+D');
      await page.getByText('已添加到书签', { exact: true }).waitFor({ timeout: 5000 });
      await page.getByRole('button', { name: '取消收藏', exact: true }).waitFor();
      const bookmarks = await getStored('ember.bookmarks.v1');
      assert.ok(Array.isArray(bookmarks) && bookmarks.some((b) => b.url === ARTICLE), '收藏应写入 localStorage');

      await page.keyboard.press('Control+Shift+B');
      await view().getByRole('heading', { name: '书签', exact: true }).waitFor({ timeout: 8000 });
      await view().getByText('长文页面 · Ember Demo', { exact: true }).waitFor();
      await snap('03-bookmarks.png');

      // 手动添加书签并二次确认删除
      await view().getByRole('button', { name: '添加书签', exact: true }).click();
      await view().getByLabel('书签标题').fill('第二页收藏');
      await view().getByLabel('书签网址').fill(DEMO2 + '?manual=1');
      await view().getByRole('button', { name: '保存书签', exact: true }).click();
      await view().getByText('第二页收藏', { exact: true }).waitFor();
      const removeBtn = view().getByRole('button', { name: '移除书签 第二页收藏', exact: true });
      await removeBtn.click();
      await removeBtn.click();
      await view().getByText('第二页收藏', { exact: true }).waitFor({ state: 'detached', timeout: 5000 });

      // 点击书签卡片返回浏览器视图并打开文章
      await view().getByRole('button', { name: /长文页面 · Ember Demo/ }).first().click();
      await waitIframeUrl(ARTICLE);
      await page.getByText('长文页面 · Ember Demo', { exact: true }).first().waitFor({ timeout: 10000 });
    });

    /* ------------------------------------------------------------------ */
    await step('05 历史记录分组、筛选、移除与跳转', async () => {
      await focusChrome();
      await page.keyboard.press('Control+H');
      await view().getByRole('heading', { name: '历史记录', exact: true }).waitFor({ timeout: 8000 });
      await view().getByText('长文页面 · Ember Demo', { exact: true }).first().waitFor();
      await view().getByText('第二页 · Ember Demo', { exact: true }).first().waitFor();
      await view().getByText('Ember 测试页', { exact: true }).first().waitFor();
      await snap('04-history.png');

      await view().getByLabel('搜索历史记录').fill('第二页');
      await page.waitForFunction(() => {
        const surface = document.querySelector('.view-surface');
        return Boolean(surface && surface.innerText.includes('第二页 · Ember Demo') && !surface.innerText.includes('长文页面 · Ember Demo'));
      });
      await view().getByRole('button', { name: '清除搜索', exact: true }).click();
      await view().getByLabel('搜索历史记录').fill('');
      await view().getByText('长文页面 · Ember Demo', { exact: true }).first().waitFor();

      const removeSecond = view().getByRole('button', { name: /^移除 第二页 · Ember Demo/ });
      const before = await removeSecond.count();
      assert.ok(before >= 1, '应至少有一条第二页历史');
      await removeSecond.first().click({ force: true });
      await page.waitForFunction(
        (expected) => {
          const surface = document.querySelector('.view-surface');
          if (!surface) return false;
          const buttons = Array.from(surface.querySelectorAll('button[aria-label^="移除 第二页 · Ember Demo"]'));
          return buttons.length === expected - 1;
        },
        before,
      );

      await view().getByRole('button', { name: /Ember 测试页/ }).first().click();
      await waitIframeUrl(DEMO1);
      await page.getByText('Ember 测试页', { exact: true }).first().waitFor({ timeout: 10000 });
    });

    /* ------------------------------------------------------------------ */
    await step('06 工作区：新建、私密空间不写历史、编辑与二次确认删除', async () => {
      await page.getByRole('button', { name: '新建工作区', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: '新建工作区', exact: true });
      await dialog.waitFor();
      await dialog.getByLabel('工作区名称').fill('研究');
      await dialog.getByRole('radio', { name: '主题色：天青', exact: true }).click();
      await dialog.getByRole('switch', { name: '私密空间', exact: true }).click();
      assert.equal(await dialog.getByRole('switch', { name: '私密空间', exact: true }).getAttribute('aria-checked'), 'true');
      await snap('05-workspace-dialog.png');
      await dialog.getByRole('button', { name: '创建工作区', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });

      const privateRail = page.getByRole('button', { name: '研究（私密空间）', exact: true });
      await privateRail.waitFor();
      await page.waitForSelector('.newtab-surface');
      await page.getByText('工作区已创建', { exact: true }).waitFor({ timeout: 5000 });

      const historyBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('ember.history.v1') || '[]').length);
      await navigateViaOmnibox(PRIVATE_URL);
      await waitIframeUrl(PRIVATE_URL);
      await page.getByText('第二页 · Ember Demo', { exact: true }).first().waitFor({ timeout: 10000 });
      await sleep(700);
      const historyAfter = await getStored('ember.history.v1');
      assert.equal(historyAfter.length, historyBefore, '私密空间的访问不应写入历史记录');
      assert.ok(!historyAfter.some((h) => h.url.includes('private=1')), '私密地址不应出现在本地历史中');
      await snap('06-private-workspace.png');

      await page.getByRole('button', { name: '日常', exact: true }).click();
      await waitIframeUrl(DEMO1);
      await privateRail.click();
      await waitIframeUrl(PRIVATE_URL);

      // 通过侧栏工作区菜单编辑
      await page.getByRole('button', { name: '工作区菜单', exact: true }).click();
      await page.getByRole('menuitem', { name: '重命名与外观', exact: true }).click();
      const editDialog = page.getByRole('dialog', { name: '编辑工作区', exact: true });
      await editDialog.waitFor();
      const nameInput = editDialog.getByLabel('工作区名称');
      assert.equal(await nameInput.inputValue(), '研究');
      await nameInput.fill('研究笔记');
      await editDialog.getByRole('button', { name: '保存更改', exact: true }).click();
      await editDialog.waitFor({ state: 'hidden' });
      await page.getByText('工作区已更新', { exact: true }).waitFor({ timeout: 5000 });
      const renamedRail = page.getByRole('button', { name: '研究笔记（私密空间）', exact: true });
      await renamedRail.waitFor();

      // 在编辑弹窗中二次确认删除
      await page.getByRole('button', { name: '工作区菜单', exact: true }).click();
      await page.getByRole('menuitem', { name: '重命名与外观', exact: true }).click();
      const editAgain = page.getByRole('dialog', { name: '编辑工作区', exact: true });
      await editAgain.waitFor();
      await editAgain.getByRole('button', { name: '删除工作区', exact: true }).click();
      const confirmBtn = editAgain.getByRole('button', { name: '再次点击确认删除', exact: true });
      await confirmBtn.waitFor();
      await confirmBtn.click();
      await editAgain.waitFor({ state: 'hidden' });
      await page.getByText('工作区已删除', { exact: true }).waitFor({ timeout: 5000 });
      assert.equal(await page.getByRole('button', { name: /^研究笔记/ }).count(), 0, '删除后工作区不应再存在');
      await waitIframeUrl(DEMO1);
      const historyFinal = await getStored('ember.history.v1');
      assert.ok(!historyFinal.some((h) => h.url.includes('private=1')), '私密访问始终不应进入历史');
    });

    /* ------------------------------------------------------------------ */
    await step('07 设置、外观实时生效与清除数据弹窗', async () => {
      await focusChrome();
      await page.keyboard.press('Control+,');
      await view().getByRole('heading', { name: '设置', exact: true }).waitFor({ timeout: 8000 });

      await view().getByLabel('显示名称').fill('探索者测试');
      await view().getByRole('radio', { name: /DuckDuckGo/ }).click();
      await view().getByRole('switch', { name: '24 小时制', exact: true }).click();
      await view().getByRole('radio', { name: /浓郁/ }).click();
      await view().getByRole('switch', { name: '胶片颗粒', exact: true }).click();
      await view().getByRole('switch', { name: '界面动效', exact: true }).click();
      let attrs = await page.evaluate(() => ({
        glow: document.documentElement.dataset.glow,
        grain: document.documentElement.dataset.grain,
        motion: document.documentElement.dataset.motion,
      }));
      assert.deepEqual(attrs, { glow: 'vivid', grain: 'off', motion: 'off' });
      await view().getByRole('switch', { name: '界面动效', exact: true }).click();
      attrs = await page.evaluate(() => ({
        glow: document.documentElement.dataset.glow,
        grain: document.documentElement.dataset.grain,
        motion: document.documentElement.dataset.motion,
      }));
      assert.deepEqual(attrs, { glow: 'vivid', grain: 'off', motion: 'on' });

      await page.waitForFunction(() => {
        try {
          const s = JSON.parse(localStorage.getItem('ember.settings.v1') || '{}');
          return s.profileName === '探索者测试' && s.searchEngineId === 'duckduckgo' && s.clock24h === false && s.glow === 'vivid' && s.grain === false && s.motion === true;
        } catch {
          return false;
        }
      });
      await snap('07-settings.png');

      await view().getByText('浏览器预览 / 自动化测试模式').scrollIntoViewIfNeeded();
      await snap('08-settings-about.png');

      await view().getByRole('button', { name: '清除本地记录…', exact: true }).click();
      const clearDialog = page.getByRole('dialog', { name: '清除本地记录？', exact: true });
      await clearDialog.waitFor();
      await clearDialog.getByText('不受影响：', { exact: false }).waitFor();
      await clearDialog.getByText('Cookie、站点缓存与网页存储', { exact: false }).waitFor();
      await snap('09-clear-data-dialog.png');
      await clearDialog.getByRole('button', { name: '取消', exact: true }).click();
      await clearDialog.waitFor({ state: 'hidden' });
      const histStill = await getStored('ember.history.v1');
      assert.ok(Array.isArray(histStill) && histStill.length > 0, '取消清除后历史记录应保留');
    });

    /* ------------------------------------------------------------------ */
    await step('08 新建标签页与添加快捷方式弹窗', async () => {
      await focusChrome();
      await page.keyboard.press('Control+T');
      await page.waitForSelector('.newtab-surface');
      const activeIsOmnibox = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label') === '地址栏与搜索栏');
      assert.equal(activeIsOmnibox, true, 'Ctrl+T 新建标签页后应聚焦地址栏');

      await page.getByRole('button', { name: '添加快捷方式', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: '添加快捷方式', exact: true });
      await dialog.waitFor();
      await dialog.getByLabel('网址').fill('gitlab.com');
      await dialog.getByLabel(/显示名称/).fill('GitLab');
      await dialog.getByText('gitlab.com').first().waitFor();
      await snap('10-add-shortcut-dialog.png');
      await dialog.getByRole('button', { name: '添加快捷方式', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByText('快捷方式已添加', { exact: true }).waitFor({ timeout: 5000 });
      await page.locator('.newtab-surface').getByText('GitLab', { exact: true }).waitFor();
      const shortcuts = await getStored('ember.shortcuts.v1');
      assert.ok(Array.isArray(shortcuts) && shortcuts.some((s) => s.url === 'https://gitlab.com/' && s.title === 'GitLab'));
    });

    /* ------------------------------------------------------------------ */
    await step('09 命令面板：搜索、键盘执行、空态与打开快捷键表', async () => {
      await focusChrome();
      await page.keyboard.press('Control+K');
      const palette = page.getByRole('dialog', { name: '命令面板', exact: true });
      await palette.waitFor();
      const list = palette.getByRole('listbox', { name: '可用命令' });
      const count = await list.getByRole('option').count();
      assert.ok(count >= 20, '命令面板应展示完整命令集，实际 ' + count);
      await snap('11-command-palette.png');

      const input = palette.getByRole('combobox', { name: '搜索命令', exact: true });
      await input.fill('下载');
      await palette.getByRole('option', { name: /打开下载/ }).waitFor();
      await page.keyboard.press('Enter');
      await palette.waitFor({ state: 'hidden' });
      await view().getByRole('heading', { name: '下载', exact: true }).waitFor({ timeout: 8000 });
      await view().getByText('还没有下载记录', { exact: true }).waitFor();
      await snap('12-downloads.png');

      await page.keyboard.press('Control+K');
      await palette.waitFor();
      await input.fill('历史');
      await palette.getByRole('option', { name: /打开历史记录/ }).waitFor();
      await page.keyboard.press('Enter');
      await palette.waitFor({ state: 'hidden' });
      await view().getByRole('heading', { name: '历史记录', exact: true }).waitFor({ timeout: 8000 });

      await page.keyboard.press('Control+K');
      await palette.waitFor();
      await input.fill('zzzz不存在');
      await palette.getByText('没有匹配的命令', { exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await palette.waitFor({ state: 'hidden' });

      await page.keyboard.press('Control+K');
      await palette.waitFor();
      await input.fill('快捷键');
      await palette.getByRole('option', { name: /查看快捷键/ }).waitFor();
      await page.keyboard.press('Enter');
      const sheet = page.getByRole('dialog', { name: '快捷键速查', exact: true });
      await sheet.waitFor({ timeout: 8000 });
      await sheet.getByText('原生快捷键桥：', { exact: false }).waitFor();
      await snap('13-shortcuts-sheet.png');
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
    });

    /* ------------------------------------------------------------------ */
    await step('10 问号打开快捷键表与侧边栏折叠', async () => {
      await view().getByRole('heading', { name: '历史记录', exact: true }).click();
      await page.keyboard.press('?');
      const sheet = page.getByRole('dialog', { name: '快捷键速查', exact: true });
      await sheet.waitFor({ timeout: 8000 });
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });

      const collapseBtn = page.getByRole('button', { name: '折叠侧边栏', exact: true });
      await collapseBtn.click();
      await page.getByRole('button', { name: '展开侧边栏', exact: true }).waitFor();
      const ui = await getStored('ember.ui.v1');
      assert.equal(ui.sidebarCollapsed, true);
      await page.getByRole('button', { name: '展开侧边栏', exact: true }).click();
      await page.getByRole('button', { name: '折叠侧边栏', exact: true }).waitFor();
    });

    /* ------------------------------------------------------------------ */
    await step('11 清除本地记录（真实移除历史/下载/已关闭标签页）', async () => {
      await page.getByRole('button', { name: '设置', exact: true }).first().click();
      await view().getByRole('heading', { name: '设置', exact: true }).waitFor();
      await view().getByRole('button', { name: '清除本地记录…', exact: true }).click();
      const clearDialog = page.getByRole('dialog', { name: '清除本地记录？', exact: true });
      await clearDialog.waitFor();
      await clearDialog.getByRole('button', { name: '清除本地记录', exact: true }).click();
      await clearDialog.waitFor({ state: 'hidden' });
      await page.getByText('本地记录已清除', { exact: true }).waitFor({ timeout: 5000 });
      await page.waitForFunction(() => {
        try {
          const h = JSON.parse(localStorage.getItem('ember.history.v1') || '[]');
          const d = JSON.parse(localStorage.getItem('ember.downloads.v1') || '[]');
          const s = JSON.parse(localStorage.getItem('ember.session.v1') || '{}');
          return Array.isArray(h) && h.length === 0 && Array.isArray(d) && d.length === 0 && Array.isArray(s.closedTabs) && s.closedTabs.length === 0;
        } catch {
          return false;
        }
      }, null, { timeout: 8000 });

      const bookmarks = await getStored('ember.bookmarks.v1');
      const shortcuts = await getStored('ember.shortcuts.v1');
      assert.ok(Array.isArray(bookmarks) && bookmarks.length >= 1, '书签不应被清除');
      assert.ok(Array.isArray(shortcuts) && shortcuts.some((s) => s.title === 'GitLab'), '快捷方式不应被清除');
      assert.equal((await getStored('ember.settings.v1')).glow, 'vivid', '设置不应被清除');
    });

    /* ------------------------------------------------------------------ */
    await step('12 重载恢复：当前标签页、设置、书签与快捷方式', async () => {
      await navigateViaOmnibox(DEMO1);
      await waitIframeUrl(DEMO1);
      await page.getByText('Ember 测试页', { exact: true }).first().waitFor({ timeout: 10000 });
      await waitHistoryPersisted(DEMO1);
      await sleep(450);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitIframeUrl(DEMO1, 15000);
      await page.getByText('Ember 测试页', { exact: true }).first().waitFor({ timeout: 10000 });
      const attrs = await page.evaluate(() => ({
        glow: document.documentElement.dataset.glow,
        grain: document.documentElement.dataset.grain,
        motion: document.documentElement.dataset.motion,
      }));
      assert.deepEqual(attrs, { glow: 'vivid', grain: 'off', motion: 'on' });
      const settings = await getStored('ember.settings.v1');
      assert.equal(settings.profileName, '探索者测试');
      assert.equal(settings.searchEngineId, 'duckduckgo');
      assert.equal(settings.clock24h, false);

      await focusChrome();
      await page.keyboard.press('Control+T');
      await page.waitForSelector('.newtab-surface');
      await page.locator('.newtab-surface').getByText(/探索者测试/).first().waitFor();
      await page.locator('.newtab-surface').getByText('GitLab', { exact: true }).waitFor();
      const history = await getStored('ember.history.v1');
      assert.ok(Array.isArray(history) && history.some((h) => h.url === DEMO1));
      assert.ok(!history.some((h) => h.url.includes('private=1')));
      await snap('14-newtab-after-reload.png');
    });

    console.log('\n结果: ' + results.filter((r) => r.ok).length + '/' + results.length + ' 项通过');
    if (pageErrors.length) {
      console.log('页面异常:');
      for (const e of pageErrors) console.log('  ' + e);
    }
    if (badResponses.length) {
      console.log('HTTP 错误响应 (' + badResponses.length + '):');
      for (const e of Array.from(new Set(badResponses)).slice(0, 10)) console.log('  ' + e);
    }
    if (consoleErrors.length) {
      console.log('Console errors (' + consoleErrors.length + '):');
      for (const e of consoleErrors.slice(0, 10)) console.log('  ' + e);
    }
    assert.equal(pageErrors.length, 0, '不应出现未捕获的页面异常');
    assert.equal(consoleErrors.length, 0, '不应出现 console.error');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) {
      server.kill('SIGTERM');
      await sleep(300);
    }
  }
}

main().catch((err) => {
  console.error('E2E 失败:', err && err.stack ? err.stack : err);
  process.exit(1);
});
