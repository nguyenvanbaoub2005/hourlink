/**
 * Khởi động Expo Metro đúng IP LAN Wi-Fi trên Windows khi máy có Docker/WSL2/Hyper-V.
 * Mặc định `npx expo start` có thể bốc nhầm IP ảo (172.x.x.x) khiến điện thoại không quét vào được app.
 *
 * Dùng:
 *   npm run start:lan
 *   npm run start:lan -- --dry-run
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const VIRTUAL_ADAPTER_RE = /(vethernet|wsl|hyper-v|docker|vmware|virtualbox|loopback|tailscale|zerotier|tun|tap)/i;

function isPrivateLanIpv4(address) {
  return (
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(address) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(address) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(address)
  );
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!Array.isArray(addrs)) continue;
    if (VIRTUAL_ADAPTER_RE.test(name)) continue;

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (!isPrivateLanIpv4(addr.address)) continue;

      let score = 0;
      if (/wi-?fi|wireless|wlan/i.test(name)) score += 30;
      else if (/ethernet/i.test(name)) score += 20;
      if (addr.address.startsWith('192.168.')) score += 15;
      else if (addr.address.startsWith('10.')) score += 10;

      candidates.push({ name, address: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

function checkEnvMismatch(lanIp) {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    console.log(`[start-lan] Không tìm thấy FE/.env — app sẽ tự nhận IP từ Metro: http://${lanIp}:8085/api`);
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/^\s*EXPO_PUBLIC_API_URL\s*=\s*(.+?)\s*$/m);
  if (!match) return;

  const currentUrl = match[1].replace(/^['"]|['"]$/g, '');
  const expectedUrl = `http://${lanIp}:8085/api`;
  if (currentUrl !== expectedUrl && /^http:\/\/\d{1,3}(\.\d{1,3}){3}:8085\/api\/?$/.test(currentUrl)) {
    console.warn('');
    console.warn(`[start-lan] ⚠ Cảnh báo: FE/.env đang trỏ ${currentUrl}`);
    console.warn(`[start-lan]   IP Wi-Fi hiện tại của máy là ${lanIp} -> nên đổi thành:`);
    console.warn(`              EXPO_PUBLIC_API_URL=${expectedUrl}`);
    console.warn('');
  }
}

function main() {
  const rawArgs = process.argv.slice(2);
  const dryRun = rawArgs.includes('--dry-run');
  const extraArgs = rawArgs.filter((arg) => arg !== '--dry-run');

  const selected = detectLanIp();
  if (!selected) {
    console.error('[start-lan] Không tìm thấy IP Wi-Fi/Ethernet nội bộ phù hợp.');
    process.exit(1);
  }

  console.log(`[start-lan] Đã chọn card "${selected.name}" -> REACT_NATIVE_PACKAGER_HOSTNAME=${selected.address}`);
  checkEnvMismatch(selected.address);

  const hasPortArg = extraArgs.some((a) => a === '-p' || a === '--port' || a.startsWith('--port='));
  const expoArgs = ['expo', 'start', '-c', ...(hasPortArg ? [] : ['-p', '8082']), ...extraArgs];

  if (dryRun) {
    console.log(`[start-lan] (dry-run) Sẽ chạy: npx ${expoArgs.join(' ')}`);
    return;
  }

  const isWin = process.platform === 'win32';
  const child = spawn(isWin ? 'npx.cmd' : 'npx', expoArgs, {
    stdio: 'inherit',
    shell: isWin,
    env: {
      ...process.env,
      REACT_NATIVE_PACKAGER_HOSTNAME: selected.address,
    },
  });

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

main();
