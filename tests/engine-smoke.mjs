import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots');
const DEMO_DIR = path.join(ROOT, 'public', 'demo');
const BIN = process.env.EMBER_BIN || path.join(ROOT, 'src-tauri', 'target', 'release', 'ember-browser');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (process.platform !== 'linux') {
  console.log('engine-smoke 是 Linux (Xvfb + xdotool) 桌面冒烟脚本；当前平台跳过。');
  process.exit(0);
}
for (const bin of ['Xvfb', 'xdotool', 'import', 'dbus-daemon']) {
  const probe = spawnSync('sh', ['-c', 'command -v ' + bin], { encoding: 'utf8' });
  if (probe.status !== 0) {
    console.error('缺少桌面测试依赖：' + bin);
    process.exit(1);
  }
}
if (!fs.existsSync(BIN)) {
  console.error('未找到桌面端可执行文件：' + BIN);
  console.error('请先运行：pnpm tauri:build --no-bundle');
  process.exit(1);
}

fs.mkdirSync(SHOTS, { recursive: true });

/* ------------------------------------------------------------------ */
/* Local fixture HTTP server                                           */
/* ------------------------------------------------------------------ */

const DOWNLOAD_BODY = Buffer.from(
  'Ember native download test file.\n' + 'Ember-0123456789abcdef-Ember-余烬不熄\n'.repeat(1100),
  'utf8',
);
const DOWNLOAD_SHA = crypto.createHash('sha256').update(DOWNLOAD_BODY).digest('hex');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const requests = [];

function makeFixtureHandler() {
  return (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      requests.push({ path: url.pathname, at: Date.now() });
      if (url.pathname === '/favicon.ico') {
        const ico = path.join(ROOT, 'public', 'favicon.ico');
        res.writeHead(200, { 'Content-Type': 'image/x-icon' });
        res.end(fs.readFileSync(ico));
        return;
      }
      if (url.pathname === '/demo/ember-sample.bin') {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': DOWNLOAD_BODY.length,
          'Content-Disposition': 'attachment; filename="ember-sample.bin"',
        });
        res.end(DOWNLOAD_BODY);
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/demo/index.html';
      if (!rel.startsWith('/demo/')) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      const name = rel.slice('/demo/'.length);
      const file = path.resolve(DEMO_DIR, name);
      if (!file.startsWith(path.resolve(DEMO_DIR) + path.sep) || !fs.existsSync(file)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(file));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(String(err));
    }
  };
}

/** 优先占用 80 端口，这样地址栏只需输入 `127.0.0.1` 就能访问 fixture。 */
function startFixtureServer() {
  return new Promise((resolve, reject) => {
    const attempt = (port) => {
      const srv = http.createServer(makeFixtureHandler());
      const onError = (err) => {
        srv.removeListener('listening', onOk);
        srv.removeListener('error', onError);
        try { srv.close(); } catch {}
        if (port === 80) attempt(0);
        else reject(err);
      };
      const onOk = () => {
        srv.removeListener('error', onError);
        srv.removeListener('listening', onOk);
        const actual = srv.address().port;
        resolve({
          server: srv,
          port: actual,
          base: actual === 80 ? 'http://127.0.0.1' : 'http://127.0.0.1:' + actual,
        });
      };
      srv.once('error', onError);
      srv.once('listening', onOk);
      srv.listen(port, '127.0.0.1');
    };
    attempt(80);
  });
}

/* ------------------------------------------------------------------ */
/* Xvfb / DBus / app helpers                                           */
/* ------------------------------------------------------------------ */

async function startXvfb() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const num = 90 + Math.floor(Math.random() * 40);
    const display = ':' + num;
    const proc = spawn('Xvfb', [display, '-screen', '0', '1500x960x24', '-nolisten', 'tcp'], {
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    let exited = false;
    proc.on('exit', () => { exited = true; });
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline && !exited) {
      const probe = spawnSync('xdotool', ['getdisplaygeometry'], { env: { ...process.env, DISPLAY: display }, encoding: 'utf8' });
      if (probe.status === 0) return { proc, display };
      await sleep(150);
    }
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error('无法启动 Xvfb');
}

function startDbus() {
  if (process.env.DBUS_SESSION_BUS_ADDRESS) return { env: process.env.DBUS_SESSION_BUS_ADDRESS, pid: null };
  const out = execFileSync('dbus-daemon', ['--session', '--fork', '--print-address=1', '--print-pid=1'], { encoding: 'utf8' }).trim().split('\n');
  return { env: out[0].trim(), pid: out[1] ? Number(out[1].trim()) : null };
}

async function main() {
  const { server, port, base: BASE } = await startFixtureServer();
  const INPUT = port === 80 ? '127.0.0.1' : '127.0.0.1:' + port;
  const xvfb = await startXvfb();
  const dbus = startDbus();
  const smokeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-smoke-'));
  for (const dir of ['Downloads', '.config', '.local/share', '.cache']) {
    fs.mkdirSync(path.join(smokeHome, dir), { recursive: true });
  }
  const env = {
    ...process.env,
    DISPLAY: xvfb.display,
    DBUS_SESSION_BUS_ADDRESS: dbus.env,
    HOME: smokeHome,
    XDG_CONFIG_HOME: path.join(smokeHome, '.config'),
    XDG_DATA_HOME: path.join(smokeHome, '.local/share'),
    XDG_CACHE_HOME: path.join(smokeHome, '.cache'),
    GDK_BACKEND: 'x11',
    WEBKIT_DISABLE_COMPOSITING_MODE: '1',
    WEBKIT_DISABLE_DMABUF_RENDERER: '1',
    LIBGL_ALWAYS_SOFTWARE: '1',
  };
  delete env.WAYLAND_DISPLAY;
  delete env.XAUTHORITY;

  let app = null;
  let appLog = [];
  let appExited = false;
  let appExitInfo = null;
  let wid = 0;
  let geom = { x: 0, y: 0, width: 1440, height: 920 };

  const startApp = async () => {
    appExited = false;
    appExitInfo = null;
    appLog = [];
    app = spawn(BIN, [], { env, cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    app.stdout.on('data', (d) => appLog.push(d.toString()));
    app.stderr.on('data', (d) => appLog.push(d.toString()));
    app.on('exit', (code, signal) => {
      appExited = true;
      appExitInfo = { code, signal };
    });
    const deadline = Date.now() + 40000;
    while (Date.now() < deadline) {
      if (appExited) throw new Error('Ember 提前退出：' + JSON.stringify(appExitInfo) + '\n' + appLog.join(''));
      const res = spawnSync('xdotool', ['search', '--onlyvisible', '--name', 'Ember'], { env, encoding: 'utf8' });
      const ids = (res.stdout || '').trim().split('\n').filter(Boolean).map(Number);
      for (const id of ids.reverse()) {
        const g = spawnSync('xdotool', ['getwindowgeometry', '--shell', String(id)], { env, encoding: 'utf8' });
        if (g.status !== 0) continue;
        const map = Object.fromEntries((g.stdout || '').trim().split('\n').map((line) => line.split('=')));
        const w = Number(map.WIDTH);
        const h = Number(map.HEIGHT);
        if (w >= 1000 && h >= 700) {
          wid = id;
          geom = { x: Number(map.X), y: Number(map.Y), width: w, height: h };
          return;
        }
      }
      await sleep(250);
    }
    throw new Error('等待 Ember 窗口超时\n' + appLog.join(''));
  };

  const xdo = (...args) => spawnSync('xdotool', args, { env, encoding: 'utf8' });
  const focusWindow = () => {
    xdo('windowfocus', '--sync', String(wid));
    xdo('windowraise', String(wid));
    xdo('mousemove', '--sync', String(geom.x + 700), String(geom.y + 20));
    return sleep(150);
  };
  const click = async (relX, relY, button = '1') => {
    xdo('mousemove', '--sync', String(geom.x + relX), String(geom.y + relY));
    await sleep(60);
    xdo('click', button);
    await sleep(200);
  };
  const key = async (combo, wait = 160) => {
    xdo('key', '--clearmodifiers', '--delay', '80', combo);
    await sleep(wait);
  };
  const typeText = async (text, wait = 700) => {
    const chunks = text.match(/[\s\S]{1,8}/g) || [text];
    for (const chunk of chunks) {
      xdo('type', '--clearmodifiers', '--delay', '45', chunk);
      await sleep(140);
    }
    if (wait) await sleep(wait);
  };
  const snap = async (name, wait = 0) => {
    if (wait) await sleep(wait);
    const file = path.join(SHOTS, name);
    const res = spawnSync('import', ['-window', String(wid), file], { env, encoding: 'utf8' });
    if (res.status !== 0) throw new Error('截图失败 ' + name + ': ' + (res.stderr || ''));
    console.log('  📸 ' + name);
  };
  const countReq = (p) => requests.filter((r) => r.path === p).length;
  const waitFor = async (fn, timeout, describe) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await fn()) return;
      await sleep(120);
    }
    throw new Error('等待超时：' + describe());
  };
  const getWinTitle = () => (xdo('getwindowname', String(wid)).stdout || '').trim();
  const waitForTitle = (needle, timeout = 12000) =>
    waitFor(() => getWinTitle().includes(needle), timeout, () => '窗口标题应包含「' + needle + '」，实际为「' + getWinTitle() + '」');
  const waitForReq = (p, minCount, timeout = 12000) =>
    waitFor(() => countReq(p) >= minCount, timeout, () => 'fixture 收到 ' + p + ' × ' + minCount + '（实际 ' + countReq(p) + ' 次；已请求：' + requests.map((r) => r.path).join(', ') + '）');
  /** 点击内容区中部的非链接文本，确保键盘焦点落入原生子 WebView */
  const clickPage = async () => {
    await click(960, 235);
    await sleep(180);
  };

  const steps = [];
  const step = async (name, fn) => {
    try {
      await fn();
      steps.push({ name, ok: true });
      console.log('  ✓ ' + name);
    } catch (err) {
      steps.push({ name, ok: false, error: err });
      console.log('  ✗ ' + name + ' — ' + (err && err.message ? err.message : String(err)));
      await snap('desktop-failure.png').catch(() => {});
      throw err;
    }
  };

  try {
    console.log('Ember 桌面引擎冒烟测试 · ' + BIN);
    console.log('  fixture: ' + BASE + (port === 80 ? '（80 端口，短输入）' : '（动态端口）') + '  HOME: ' + smokeHome);
    await startApp();
    await sleep(2200);
    await focusWindow();

    await step('01 启动无边框主窗口并显示起始页', async () => {
      assert.ok(geom.width >= 1400 && geom.height >= 900, '窗口尺寸应接近 1440×920，实际 ' + JSON.stringify(geom));
      await waitForTitle('新建标签页 — Ember');
      await snap('desktop-01-newtab.png', 400);
    });

    await step('02 地址栏导航到本地页面（创建原生子 WebView）', async () => {
      await click(700, 66);
      await sleep(250);
      await typeText(INPUT, 800);
      await snap('desktop-02a-typed-url.png');
      await key('Return', 500);
      await waitForReq('/', 1);
      await waitForTitle('Ember 测试页');
      await snap('desktop-02-native-navigate.png', 800);
    });

    await step('03 网页内 Ctrl+T 快捷键桥 + 新标签页自动聚焦地址栏', async () => {
      await clickPage();
      await key('ctrl+t', 700);
      await waitForTitle('新建标签页 — Ember');
      await snap('desktop-03-ctrl-t-newtab.png');
      await typeText(INPUT, 800);
      await key('Return', 500);
      await waitForReq('/', 2);
      await waitForTitle('Ember 测试页');
      await snap('desktop-04-two-tabs-index.png', 800);
    });

    await step('04 链接导航到长文页 + Ctrl+F 页内查找（WebView 保持可见）', async () => {
      await clickPage();
      await key('Tab', 220);
      await key('Tab', 220);
      await snap('desktop-05-focus-article-link.png');
      await key('Return', 500);
      await waitForReq('/demo/article.html', 1);
      await waitForTitle('长文页面 · Ember Demo');
      await snap('desktop-06-article.png', 700);
      await key('ctrl+f', 600);
      await snap('desktop-07-findbar-open.png');
      await typeText('Ember', 1100);
      await snap('desktop-08-find-ember.png', 500);
      await key('Return', 500);
      await snap('desktop-09-find-next.png', 300);
      await key('Escape', 600);
      await snap('desktop-10-after-find-close.png', 400);
    });

    await step('05 网页内 Ctrl+L 再次导航 + Alt+←/→ 前进后退 + 缩放', async () => {
      await key('ctrl+l', 500);
      await typeText(INPUT, 700);
      await snap('desktop-11a-ctrl-l-typed.png');
      await key('Return', 500);
      await waitForReq('/', 3);
      await waitForTitle('Ember 测试页');
      await snap('desktop-11-ctrl-l-navigated.png', 700);
      await clickPage();
      await key('alt+Left', 500);
      await waitForTitle('长文页面 · Ember Demo');
      await snap('desktop-12-back-to-article.png', 600);
      await key('alt+Right', 500);
      await waitForTitle('Ember 测试页');
      await sleep(500);
      await key('ctrl+equal', 700);
      await snap('desktop-13-zoom-in.png');
      await key('ctrl+0', 450);
    });

    await step('06 网页内触发真实下载，产物写入 Downloads/Ember 并校验 sha256', async () => {
      await clickPage();
      await key('Tab', 200);
      await key('Tab', 200);
      await key('Tab', 220);
      await snap('desktop-14-download-link-focused.png');
      await key('Return', 400);
      await waitForReq('/demo/ember-sample.bin', 1, 10000);
      const dlDir = path.join(smokeHome, 'Downloads', 'Ember');
      let found = null;
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        if (fs.existsSync(dlDir)) {
          for (const n of fs.readdirSync(dlDir).filter((x) => x.startsWith('ember-sample'))) {
            try {
              const full = path.join(dlDir, n);
              const data = fs.readFileSync(full);
              if (data.length === DOWNLOAD_BODY.length) {
                const sha = crypto.createHash('sha256').update(data).digest('hex');
                if (sha === DOWNLOAD_SHA) {
                  found = { full, size: data.length };
                  break;
                }
              }
            } catch {}
          }
        }
        if (found) break;
        await sleep(200);
      }
      assert.ok(found, '应下载到 ' + dlDir + '（sha256 一致）；目录内容：' + (fs.existsSync(dlDir) ? fs.readdirSync(dlDir).join(', ') : '不存在') + '；应用日志尾部：\n' + appLog.join('').slice(-1200));
      console.log('    ↳ 已保存 ' + found.full + ' (' + found.size + ' bytes, sha256 一致)');
      await snap('desktop-15-after-download.png', 500);
      await key('ctrl+j', 900);
      await snap('desktop-16-downloads-view.png', 500);
    });

    await step('07 命令面板（遮挡并暂挂原生 WebView）+ 执行命令 + Esc 恢复', async () => {
      await key('ctrl+Tab', 900);
      await waitForTitle('Ember 测试页');
      await snap('desktop-17-back-to-page.png', 500);
      await key('ctrl+k', 700);
      await snap('desktop-18-palette-over-page.png', 500);
      await typeText('short', 500);
      await snap('desktop-18b-palette-filtered.png');
      await key('Return', 800);
      await snap('desktop-19-shortcuts-sheet.png', 400);
      await key('Escape', 700);
      await snap('desktop-20-back-to-web.png', 500);
    });

    await step('08 Ctrl+, 打开设置并滚动到运行时信息', async () => {
      await key('ctrl+comma', 900);
      await snap('desktop-21-settings.png', 400);
      await click(900, 560);
      for (let i = 0; i < 18; i += 1) {
        xdo('click', '5');
        await sleep(70);
      }
      await snap('desktop-22-settings-runtime.png', 600);
      await key('ctrl+Tab', 900);
      await waitForTitle('Ember 测试页');
      await snap('desktop-23-return-browser.png', 600);
    });

    await step('09 自定义标题栏关闭按钮结束进程', async () => {
      await click(geom.width - 23, 18);
      const deadline = Date.now() + 6000;
      while (Date.now() < deadline && !appExited) await sleep(120);
      assert.equal(appExited, true, '点击关闭按钮后进程应退出；日志：\n' + appLog.join('').slice(-800));
    });

    await step('10 重新启动后恢复会话与本地存储（原生 WebView 懒创建）', async () => {
      await startApp();
      await sleep(2200);
      await focusWindow();
      await waitForTitle('Ember 测试页');
      await waitForReq('/', 4);
      await snap('desktop-24-relaunch-restored.png', 1000);
      assert.ok(fs.existsSync(path.join(smokeHome, '.local', 'share')), '应用数据目录应已生成');
    });

    console.log('\n桌面冒烟测试完成：' + steps.filter((s) => s.ok).length + '/' + steps.length + ' 步完成，截图位于 ' + SHOTS);
  } finally {
    if (app && !appExited) {
      try { app.kill('SIGTERM'); } catch {}
      await sleep(400);
      if (!appExited) { try { app.kill('SIGKILL'); } catch {} }
    }
    server.close();
    try { xvfb.proc.kill('SIGTERM'); } catch {}
    if (dbus.pid) { try { process.kill(dbus.pid, 'SIGTERM'); } catch {} }
    if (appLog.length && steps.some((s) => !s.ok)) {
      console.log('--- 应用日志尾部 ---');
      console.log(appLog.join('').slice(-3000));
    }
    if (!process.env.KEEP_SMOKE_HOME) {
      try { fs.rmSync(smokeHome, { recursive: true, force: true }); } catch {}
    } else {
      console.log('保留测试 HOME：' + smokeHome);
    }
  }
}

main().catch((err) => {
  console.error('桌面冒烟测试失败：', err && err.stack ? err.stack : err);
  process.exit(1);
});
