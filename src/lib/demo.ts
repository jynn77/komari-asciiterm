import type { Node } from "./api.ts"

function metrics(cpu: number, memUsed: number, memTotal: number, diskUsed: number, diskTotal: number, rx: number, tx: number, uptimeSeconds: number) {
  return {
    uptime: uptimeSeconds,
    cpu,
    load: [cpu / 100 * 4, cpu / 100 * 3.5, cpu / 100 * 3] as [number, number, number],
    mem_total: memTotal,
    mem_used: memUsed,
    swap_total: memTotal / 2,
    swap_used: memTotal / 8,
    disk_total: diskTotal,
    disk_used: diskUsed,
    net_rx: rx,
    net_tx: tx,
    total_rx: rx * 86400 * 12,
    total_tx: tx * 86400 * 12,
    month_rx: rx * 86400 * 12,
    month_tx: tx * 86400 * 12,
    tcp: 42,
    udp: 18,
    procs: 96,
  }
}

const base = {
  sort: 0,
  public: true,
  last_seen: Date.now(),
  last_seen_ago: 0,
  os: "Debian GNU/Linux 12",
  kernel: "6.1.0-28-amd64",
  arch: "x86_64",
  virt: "kvm",
  cpu_name: "AMD EPYC 7R13",
  cpu_cores: 8,
  agent_version: "1.0.0",
  price: 49,
  currency: "CNY",
  billing_cycle: "30",
  expires_at: "2027-01-08T00:00:00Z",
  traffic_limit: 1024 ** 3 * 1024,
  traffic_mode: "max",
  traffic_reset_day: 1,
  total_rx: 0,
  total_tx: 0,
  month_rx: 0,
  month_tx: 0,
  month_start: "2026-12-01",
  day_rx: 0,
  day_tx: 0,
}

export const demoNodes: Node[] = [
  { ...base, id: 1, name: "hk-01 · 香港", country: "HK", group: "亚太", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(23, 3.2 * 1024 ** 3, 8 * 1024 ** 3, 31 * 1024 ** 3, 80 * 1024 ** 3, 12_400_000, 3_100_000, 90061) },
  { ...base, id: 2, name: "sg-02 · 新加坡", country: "SG", group: "亚太", online: true, mem_total: 4 * 1024 ** 3, swap_total: 2 * 1024 ** 3, disk_total: 40 * 1024 ** 3, metrics: metrics(67, 2.8 * 1024 ** 3, 4 * 1024 ** 3, 18 * 1024 ** 3, 40 * 1024 ** 3, 8_200_000, 1_700_000, 3660) },
  { ...base, id: 3, name: "jp-03 · 东京", country: "JP", group: "亚太", online: true, mem_total: 16 * 1024 ** 3, swap_total: 8 * 1024 ** 3, disk_total: 160 * 1024 ** 3, metrics: metrics(41, 7.1 * 1024 ** 3, 16 * 1024 ** 3, 64 * 1024 ** 3, 160 * 1024 ** 3, 21_500_000, 5_400_000, 172800) },
  { ...base, id: 4, name: "us-04 · 洛杉矶", country: "US", group: "美洲", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(88, 6.9 * 1024 ** 3, 8 * 1024 ** 3, 52 * 1024 ** 3, 80 * 1024 ** 3, 5_600_000, 2_200_000, 604800) },
  { ...base, id: 5, name: "de-05 · 法兰克福", country: "DE", group: "欧洲", online: true, mem_total: 4 * 1024 ** 3, swap_total: 2 * 1024 ** 3, disk_total: 40 * 1024 ** 3, metrics: metrics(12, 1.1 * 1024 ** 3, 4 * 1024 ** 3, 9 * 1024 ** 3, 40 * 1024 ** 3, 3_400_000, 900_000, 2592000) },
  { ...base, id: 6, name: "uk-06 · 伦敦", country: "GB", group: "欧洲", online: false, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: null },
  { ...base, id: 7, name: "kr-07 · 首尔", country: "KR", group: "亚太", online: true, mem_total: 8 * 1024 ** 3, swap_total: 4 * 1024 ** 3, disk_total: 80 * 1024 ** 3, metrics: metrics(35, 4.4 * 1024 ** 3, 8 * 1024 ** 3, 22 * 1024 ** 3, 80 * 1024 ** 3, 9_800_000, 2_800_000, 432000) },
  { ...base, id: 8, name: "ca-08 · 多伦多", country: "CA", group: "美洲", online: true, mem_total: 16 * 1024 ** 3, swap_total: 8 * 1024 ** 3, disk_total: 160 * 1024 ** 3, metrics: metrics(54, 9.2 * 1024 ** 3, 16 * 1024 ** 3, 71 * 1024 ** 3, 160 * 1024 ** 3, 7_100_000, 1_900_000, 1209600) },
]
