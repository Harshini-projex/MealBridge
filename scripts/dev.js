const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const lockPath = path.join(root, '.mealbridge-dev.lock');
const backendEnvPath = path.join(root, 'backend', '.env');
const backendEnv = fs.existsSync(backendEnvPath) ? fs.readFileSync(backendEnvPath, 'utf8') : '';
const apiPort = Number(process.env.PORT || backendEnv.match(/^\s*PORT\s*=\s*['"]?(\d+)/m)?.[1] || 5000);
const webPort = Number(process.env.VITE_PORT || 5173);
const webCandidates = [webPort, webPort + 1];
let lock;
let ownsLock = false;
let child;
let stopping = false;

function portIsOpen(port) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const finish = open => { socket.destroy(); resolve(open); };
    socket.setTimeout(700, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function getText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return { ok: response.ok, text: await response.text() };
  } catch {
    return { ok: false, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

async function isMealBridgeApi() {
  const response = await getText(`http://127.0.0.1:${apiPort}/api/health`);
  try { return response.ok && JSON.parse(response.text).ok === true; } catch { return false; }
}

async function isMealBridgeWeb(port) {
  const response = await getText(`http://127.0.0.1:${port}/`);
  return response.ok && /<div id="root"><\/div>/i.test(response.text) && /MealBridge/i.test(response.text);
}

async function acquireLock() {
  try {
    lock = await fs.promises.open(lockPath, 'wx');
    ownsLock = true;
    await lock.writeFile(`${process.pid}\n`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const owner = Number((await fs.promises.readFile(lockPath, 'utf8').catch(() => '')).trim());
    if (owner && owner !== process.pid) {
      try {
        process.kill(owner, 0);
        console.log(`MealBridge dev launcher ${owner} is already running. Use its existing frontend URL (default http://localhost:${webPort}) and API URL http://localhost:${apiPort}; do not start a second copy.`);
        process.exit(0);
      } catch { await fs.promises.rm(lockPath, { force: true }); return acquireLock(); }
    }
    await fs.promises.rm(lockPath, { force: true });
    return acquireLock();
  }
}

async function releaseLock() {
  if (!ownsLock) return;
  await lock?.close().catch(() => {});
  await fs.promises.rm(lockPath, { force: true }).catch(() => {});
  ownsLock = false;
}

process.on('exit', () => {
  if (ownsLock) {
    try { fs.unlinkSync(lockPath); } catch {}
  }
});

async function main() {
  await acquireLock();
  const apiOpen = await portIsOpen(apiPort);
  const apiReady = apiOpen && await isMealBridgeApi();
  const openWebPorts = [];
  for (const port of webCandidates) if (await portIsOpen(port)) openWebPorts.push(port);
  let webPortInUse = null;
  for (const port of openWebPorts) {
    if (await isMealBridgeWeb(port)) { webPortInUse = port; break; }
  }

  const foreignPorts = [];
  if (apiOpen && !apiReady) foreignPorts.push(apiPort);
  if (!webPortInUse) foreignPorts.push(...openWebPorts);
  if (foreignPorts.length) {
    console.error(`MealBridge did not start because port${foreignPorts.length > 1 ? 's' : ''} ${foreignPorts.join(', ')} ${foreignPorts.length > 1 ? 'are' : 'is'} occupied by a service that did not identify as MealBridge.`);
    console.error('Stop the previous MealBridge terminal with Ctrl+C, then run npm run dev once from the project root.');
    console.error(`To inspect listeners in PowerShell: Get-NetTCPConnection -State Listen -LocalPort ${[apiPort, ...webCandidates].join(',')} | Select-Object LocalPort,OwningProcess`);
    await releaseLock();
    process.exitCode = 1;
    return;
  }

  if (apiReady) console.log(`Reusing MealBridge API at http://localhost:${apiPort}`);
  if (webPortInUse) console.log(`Reusing MealBridge web app at http://localhost:${webPortInUse}`);
  if (apiReady && webPortInUse) {
    console.log('MealBridge is already running. Reuse the URLs above; no second server was started.');
    await releaseLock();
    return;
  }

  const commands = [];
  const labels = [];
  if (!apiReady) { labels.push('api'); commands.push('npm run dev --prefix backend'); }
  if (!webPortInUse) { labels.push('web'); commands.push('npm run dev --prefix frontend'); }
  console.log('Starting the missing MealBridge service(s). Use Ctrl+C here to stop this development session.');
  const concurrentlyPath = path.join(root, 'node_modules', 'concurrently', 'dist', 'bin', 'concurrently.js');
  child = spawn(process.execPath, [concurrentlyPath, '-k', '-n', labels.join(','), '-c', 'green,cyan', ...commands], { cwd: root, stdio: 'inherit' });
  const stop = signal => {
    if (stopping) return;
    stopping = true;
    child?.kill(signal);
  };
  process.once('SIGINT', () => stop('SIGINT'));
  process.once('SIGTERM', () => stop('SIGTERM'));
  child.once('error', async error => {
    console.error('Could not start MealBridge services:', error.message);
    await releaseLock();
    process.exitCode = 1;
  });
  child.once('close', async code => {
    await releaseLock();
    process.exitCode = code ?? (stopping ? 0 : 1);
  });
}

main().catch(async error => {
  console.error('MealBridge startup check failed:', error.message);
  await releaseLock();
  process.exitCode = 1;
});
