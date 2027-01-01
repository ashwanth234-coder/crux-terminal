import { BASE_RPCS } from "./network.ts";

/**
 * Whether an address is a coin or a wallet, read on the chain (founder 2026-12-02: the Desk planned "Buy $2 of COIN"
 * at 0x734A…e829, the trader's own wallet: an address with no market was taken as a coin and named COIN). A coin is a
 * token: a contract (EVM) or a mint owned by a token program (Solana). A wallet is never a coin.
 *   "coin": a token is there; "wallet": a wallet (or nothing) is there; "unknown": the chain couldn't be read.
 */
export type AddressKind = "coin" | "wallet" | "unknown";
export type EvmChainName = "base" | "bnb" | "robinhood" | "elysium";

const EVM_RPCS: Record<EvmChainName, string[]> = {
  base: BASE_RPCS,
  bnb: ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.bnbchain.org"],
  robinhood: [process.env.NEXT_PUBLIC_ROBINHOOD_RPC ?? "https://rpc.mainnet.chain.robinhood.com"],
  elysium: ["https://elysium-rpc.publicnode.com", "https://rpc.elysium.kinetiq.xyz"],
};
/** EIP-7702: a wallet that delegates to code still is a wallet (its code is this marker plus an address). */
const DELEGATION = /^0xef0100[0-9a-f]{40}$/i;

/** What an EVM chain's code says about the address. Pure, for tests. */
export function kindOfCode(code: string): AddressKind {
  return code === "0x" || code === "" || DELEGATION.test(code) ? "wallet" : "coin";
}

type Fetch = typeof fetch;

async function codeOn(chain: EvmChainName, address: string, f: Fetch): Promise<string | null> {
  for (const url of EVM_RPCS[chain]) {
    try {
      const r = await f(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, "latest"] }), signal: AbortSignal.timeout(6_000) });
      const j = (await r.json()) as { result?: string };
      if (typeof j.result === "string") return j.result;
    } catch {
      // the next node
    }
  }
  return null;
}

/**
 * An EVM address's kind and the chain its token lives on: a token on any of the chains is a coin (there); none
 * anywhere is a wallet; a chain that couldn't be read leaves it unknown (never guessed a coin).
 */
export async function evmAddressKind(address: string, chains: EvmChainName[] = ["base", "bnb", "robinhood", "elysium"], f: Fetch = fetch): Promise<{ kind: AddressKind; chain?: EvmChainName }> {
  const codes = await Promise.all(chains.map((c) => codeOn(c, address, f)));
  const at = codes.findIndex((c) => c !== null && kindOfCode(c) === "coin");
  if (at >= 0) return { kind: "coin", chain: chains[at] };
  return codes.every((c) => c !== null) ? { kind: "wallet" } : { kind: "unknown" };
}

const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

/** A Solana address: a mint (an account a token program owns) is a coin; anything else, or nothing, is a wallet. */
export async function solanaAddressKind(address: string, f: Fetch = fetch): Promise<AddressKind> {
  const url = typeof window !== "undefined" ? `${window.location.origin}/api/solana` : "https://api.mainnet-beta.solana.com";
  try {
    const r = await f(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [address, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }] }), signal: AbortSignal.timeout(6_000) });
    const j = (await r.json()) as { result?: { value: { owner?: string } | null } };
    if (!j.result) return "unknown";
    return j.result.value?.owner && TOKEN_PROGRAMS.has(j.result.value.owner) ? "coin" : "wallet";
  } catch {
    return "unknown";
  }
}
