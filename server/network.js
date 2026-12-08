// Smart LAN interface discovery (deprioritizes VPN TUN / WSL / Hyper-V adapters) + SVG QR code

const os = require('node:os');
const QRCode = require('qrcode');

const VIRTUAL_OR_VPN = /vpn|proton|tun|tap|wireguard|tailscale|zerotier|vethernet|wsl|docker|vmware|virtualbox|hamachi|loopback|clash|mihomo|sing-box|meta/i;
const PREFERRED_LAN = /wlan|wi-?fi|ethernet|以太网|无线/i;

function listLanAddresses(port) {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  let hasVpn = false;

  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      if (a.address.startsWith('169.254.')) continue;
      const isVpnOrVirtual = VIRTUAL_OR_VPN.test(name);
      if (/vpn|proton|clash|wireguard|tun/i.test(name)) hasVpn = true;
      const isPrivate192 = a.address.startsWith('192.168.');
      const isPrivate172 = /^172\.(1[6-9]|2\d|3[01])\./.test(a.address);
      const isPrivate10 = a.address.startsWith('10.');

      let score = 0;
      if (PREFERRED_LAN.test(name)) score += 50;
      if (isPrivate192) score += 30;
      else if (isPrivate172) score += 18;
      else if (isPrivate10) score += 10;
      if (isVpnOrVirtual) score -= 80;

      candidates.push({
        name,
        ip: a.address,
        url: `http://${a.address}:${port}`,
        isVpnOrVirtual,
        score,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const primary = candidates[0] || { name: 'localhost', ip: '127.0.0.1', url: `http://127.0.0.1:${port}`, isVpnOrVirtual: false, score: 0 };
  return {
    port,
    localUrl: `http://127.0.0.1:${port}`,
    primaryUrl: primary.url,
    primaryIp: primary.ip,
    primaryInterface: primary.name,
    hasVpn,
    interfaces: candidates,
  };
}

async function generateQrSvg(text) {
  return QRCode.toString(text, {
    type: 'svg',
    margin: 1,
    width: 240,
    color: {
      dark: '#0F2942',
      light: '#FFFFFF',
    },
  });
}

module.exports = { listLanAddresses, generateQrSvg };
