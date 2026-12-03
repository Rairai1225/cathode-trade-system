import { networkInterfaces } from "node:os";

export const WEB_PORT = 3000;
export const API_PORT = 3001;

export function isPrivateIpv4(address) {
  return (
    /^10\./.test(address) ||
    /^192\.168\./.test(address) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)
  );
}

export function getLanIpv4Addresses(interfaces = networkInterfaces()) {
  const addresses = [];

  for (const [name, entries = []] of Object.entries(interfaces)) {
    for (const entry of entries) {
      const family = entry.family === "IPv4" || entry.family === 4;
      if (!family || entry.internal || !entry.address) continue;
      addresses.push({
        name,
        address: entry.address,
        private: isPrivateIpv4(entry.address),
      });
    }
  }

  return addresses.sort((left, right) => Number(right.private) - Number(left.private));
}

export function getPreferredLanIp(interfaces = networkInterfaces()) {
  return getLanIpv4Addresses(interfaces)[0]?.address || "";
}

export function buildLanAccessInfo(ipAddress) {
  if (!ipAddress) return null;
  return {
    ipAddress,
    webPort: WEB_PORT,
    apiPort: API_PORT,
    pdaTestUrl: `http://${ipAddress}:${WEB_PORT}/pda-test`,
    apiHealthUrl: `http://${ipAddress}:${API_PORT}/api/health`,
    apiV1HealthUrl: `http://${ipAddress}:${API_PORT}/api/v1/health`,
  };
}
