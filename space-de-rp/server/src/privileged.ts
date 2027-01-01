// Capacidades de host: validação anti-SSRF do endereço base do provedor
// (DNS + faixas privadas), portada de provider.mjs da base do Claude.
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export const contracts = definePrivilegedContracts({
  checkBaseUrl: {
    request: z.object({ url: z.string() }),
    response: z.object({ base: z.string().nullable(), error: z.string().nullable() }),
  },
});

const bad = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["224.0.0.0", 3]] as [string, number][]) bad.addSubnet(a, n);

export const handlers = definePrivilegedHandlers(contracts, {
  async checkBaseUrl({ url }) {
    let u: URL;
    try { u = new URL(url); } catch { return { base: null, error: "Endereço base inválido." }; }
    if (u.protocol !== "https:" || u.username || u.search) {
      return { base: null, error: "Use um endereço https simples (o servidor do Space não alcança endereços locais como o Ollama no seu computador)." };
    }
    const host = u.hostname.replace(/^\[|\]$/g, "");
    let ips: { address: string; family: number }[];
    try {
      ips = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
    } catch {
      return { base: null, error: "Domínio não encontrado." };
    }
    if (ips.some((i) => (i.family === 4 ? bad.check(i.address) : !/^[23]/.test(i.address)))) {
      return { base: null, error: "Endereço interno bloqueado." };
    }
    return { base: u.href.replace(/\/$/, ""), error: null };
  },
});
