"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCreateWallet, usePrivy, useSigners, useSignTypedData, useWallets } from "@privy-io/react-auth";
import { serverHealth } from "@/lib/serverHealth";
import { RELAY_URL } from "@/lib/readCache";
import { useCreateWallet as useCreateSolanaWallet, useWallets as useSolanaWallets } from "@privy-io/react-auth/solana";
import { erc20Abi, getAddress, zeroAddress, type Address, type Hex } from "viem";
import { useBytecode, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import {
  ACCOUNT_FACTORY,
  ACCOUNT_FACTORY_V2,
  ACCOUNT_FACTORY_V3,
  ACCOUNT_FACTORY_V3_PREVIOUS,
  previousAccountOf,
  hasCruxAccount,
  accountFactoryAbi,
  cruxAccountAbi,
  mineAccountV3,
  predictAccountV3,
  rememberV3,
  type AccountSigner,
  type V3Account,
} from "@/lib/account";
import { TESTNET } from "@/lib/chains";
import { TESTNET_USDC } from "@/lib/intents";
import { testOverride } from "@/lib/testOverrides";
import { privateKeyToAccount } from "viem/accounts";

/** eth_signTypedData_v4 JSON: bigints as decimal strings, nested structs included. */
const plain = (v: unknown): unknown =>
  typeof v === "bigint"
    ? v.toString()
    : Array.isArray(v)
      ? v.map(plain)
      : v !== null && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
        : v;

const EIP712_DOMAIN = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
];

export type CruxAccountState = {
  /** Privy has loaded (the login state is known). */
  ready: boolean;
  loggedIn: boolean;
  /** How the trader logged in, for the header ("ana@…", "Google"). */
  label: string | null;
  login: () => void;
  logout: () => Promise<void>;
  /** The login key (Privy embedded wallet): the account's owner. Null until it exists. */
  owner: Address | null;
  /**
   * The CruxAccount address: the deposit address, valid before the account is deployed. The 5afe V3 account once its
   * factory is live (null until the trader picks its withdrawal wallet: `setup`), else V2, else V1.
   */
  account: Address | null;
  /** The account has standing orders (CruxAccountV2, which V3 accounts are too). */
  v2: boolean;
  /** The 5afe account's salt fields: one account that trades and launches (gasless, on CruxFactoryV8). */
  v3: V3Account | null;
  /** V3 is live but this trader hasn't picked the withdrawal wallet their 5afe account is born bound to. */
  setup: { needed: boolean; suggested: Address | null; create: (withdrawalAddress: Address) => Promise<void> };
  /** Earlier accounts (V2, V1) once a newer one is live: funds left there can be withdrawn and moved over. */
  legacy: LegacyAccount[];
  /** The account named as creator of gasless launches: the V3 account, or (before V3) the V1 one, which V7 knows. */
  launchAccount: Address | null;
  deployed: boolean;
  /** Bound withdrawal address, or null while none is (the account isn't protected yet). */
  withdrawalAddress: Address | null;
  pendingWithdrawalAddress: Address | null;
  /** Unix seconds a pending change can be finalized. */
  withdrawalChangeEta: number | null;
  /** The account's test USDC (6 decimals), null while unknown. */
  usdc: bigint | null;
  /** Signs account messages with the login key, silently. Null until the embedded wallet is ready. */
  sign: AccountSigner | null;
  refresh: () => void;
};

export type LegacyAccount = { account: Address; label: "V1" | "V2" | "previous"; usdc: bigint | null; withdrawalAddress: Address | null };

// The current factory's account is remembered under v5 (FactoryV5, 2026-11-18); v4 holds the previous one's (FactoryV4).
const v3Key = (owner: Address) => `crux.account.v5.${owner.toLowerCase()}`;
const previousKey = (owner: Address) => `crux.account.v4.${owner.toLowerCase()}`;
/** Set once a full search found no previous account for this login key: none can appear later, so it isn't searched again. */
const noPreviousKey = (owner: Address) => `crux.account.v4.none.${owner.toLowerCase()}`;
function knownNone(owner: Address): boolean {
  try {
    return localStorage.getItem(noPreviousKey(owner)) === "1";
  } catch {
    return false;
  }
}
/** Saved accounts already checked against this network's factory (loadV3 runs every render). */
const checkedV3 = new Map<string, V3Account | null>();
function loadV3(owner: Address, key = v3Key): V3Account | null {
  try {
    const raw = localStorage.getItem(key(owner));
    if (!raw) return null;
    const known = checkedV3.get(`${key(owner)}|${raw}`);
    if (known !== undefined) return known;
    const j = JSON.parse(raw) as { account: Address; withdrawalAddress: Address; nonce: string };
    const v3: V3Account = { account: getAddress(j.account), withdrawalAddress: getAddress(j.withdrawalAddress), nonce: BigInt(j.nonce) };
    // Only an account this network's factory makes counts. A browser that used Crux on the test network kept that
    // network's account under the same key, and the real site then showed it as the Savings Vault: real money sent
    // there couldn't be paid out (founder 2026-12-03, $1.88). Such a record is dropped; the account is set up afresh.
    const factory = key === previousKey ? ACCOUNT_FACTORY_V3_PREVIOUS : ACCOUNT_FACTORY_V3;
    const ok = factory !== null && predictAccountV3(factory, owner, v3.withdrawalAddress, v3.nonce) === v3.account;
    checkedV3.set(`${key(owner)}|${raw}`, ok ? v3 : null);
    if (!ok) localStorage.removeItem(key(owner));
    return ok ? v3 : null;
  } catch {
    return null;
  }
}

/** Solana wallets whose server signer is being added on this page (every useCruxAccount shares one attempt). */
const signerAdding = new Set<string>();
/**
 * Logins whose login key / Solana wallet is being made on this page. Shared by every useCruxAccount on the page: with a
 * flag per hook, each mounted copy made its own and a new login got five 0x keys in 3 s (founder 2026-12-07), so the
 * server traded from one and the page launched from another ("Something changed. Please try launching again").
 */
const makingKeyFor = new Set<string>();
const makingSolanaFor = new Set<string>();

/** The 0x wallet Crux's server trades and launches from for this login (it takes the first Privy lists), or null. */
async function serverWalletOf(token: string): Promise<string | null> {
  const res = await fetch(`${RELAY_URL}/v1/base/holdings`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ token }) });
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; wallet?: string };
  return j.ok && j.wallet ? j.wallet : null;
}

/** The logged-in trader's Crux account (lib/account.ts): login state, addresses, protection and balance. */
export function useCruxAccount(): CruxAccountState {
  const { ready, authenticated, login, logout, user, getAccessToken } = usePrivy();
  const { ready: walletsReady, wallets } = useWallets();
  const { signTypedData } = useSignTypedData();
  const { createWallet } = useCreateWallet();
  // The login key. Some early logins have two embedded keys (Privy made two at once): the one that owns a Crux account
  // is the login key, found once per login and remembered here (it moved to the other one on 2026-11-18 when Privy
  // listed them the other way round, and the page asked to create an account the login already had).
  const privyKeys = wallets.filter((w) => w.walletClientType === "privy");
  const keyList = privyKeys.map((w) => w.address.toLowerCase()).join(",");
  const keyStore = user?.id ? `crux.loginkey2.${user.id}` : null;
  let savedKey: string | null = null;
  try {
    savedKey = keyStore ? localStorage.getItem(keyStore) : null;
  } catch {
    savedKey = null;
  }
  const client = usePublicClient({ chainId: TESTNET.id });
  const [pickedKey, setPickedKey] = useState<{ user: string; key: string } | null>(null);
  const [pickRetry, setPickRetry] = useState(0);
  const pickingFor = useRef<string | null>(null);
  const savedValid = savedKey !== null && privyKeys.some((w) => w.address.toLowerCase() === savedKey!.toLowerCase());
  useEffect(() => {
    const userId = user?.id;
    if (!userId || privyKeys.length < 2 || !client || savedValid || pickingFor.current === `${userId}|${keyList}`) return;
    pickingFor.current = `${userId}|${keyList}`;
    void (async () => {
      // 1. A Crux account remembered on this device; 2. the wallet the server trades from (one quick call: a launch's
      // 5afe address is mined for the wallet that sends it, and cash moved to Base lands where the page looks);
      // 3. only if the server can't say, a Crux account found on chain (a slow scan per key: with five keys the top bar
      // sat on "…", founder 2026-12-07).
      let pick: Address | null = null;
      for (const w of privyKeys) {
        const k = getAddress(w.address);
        if (loadV3(k) || loadV3(k, previousKey)) {
          pick = k;
          break;
        }
      }
      if (!pick) {
        const token = await getAccessToken();
        const server = token ? await serverWalletOf(token).catch(() => null) : null;
        if (server && privyKeys.some((w) => w.address.toLowerCase() === server.toLowerCase())) pick = getAddress(server);
      }
      if (!pick) {
        for (const w of privyKeys) {
          const k = getAddress(w.address);
          if (await hasCruxAccount(client as never, k)) {
            pick = k;
            break;
          }
        }
      }
      if (!pick) pick = getAddress(privyKeys[0].address);
      try {
        localStorage.setItem(`crux.loginkey2.${userId}`, pick);
      } catch {
        // Private mode: found again next visit.
      }
      setPickedKey({ user: userId, key: pick });
    })().catch(() => {
      pickingFor.current = null;
      setTimeout(() => setPickRetry((n) => n + 1), 3_000);
    });
    // privyKeys is a fresh array each render; keyList says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, keyList, client, savedValid, pickRetry]);
  const loginKey = savedValid ? savedKey : pickedKey && pickedKey.user === user?.id ? pickedKey.key : null;
  const embedded = privyKeys.length < 2 ? privyKeys[0] : privyKeys.find((w) => loginKey !== null && w.address.toLowerCase() === loginKey.toLowerCase());
  // The login key is made here, right after login, in the background (PrivyProvider: Privy makes none on login; its
  // own "Creating your wallet" box sat for minutes on a new Google login, demo recording 2026-12-07, racing the backup
  // creation that used to run here too). One creation at a time; a failure is retried twice, 3 s apart.
  const hasKey = Boolean(user?.linkedAccounts.some((x) => x.type === "wallet" && "walletClientType" in x && x.walletClientType === "privy"));
  const keyTries = useRef(0);
  const [keyRetry, setKeyRetry] = useState(0);
  useEffect(() => {
    const id = user?.id;
    if (!id || !ready || !authenticated || !walletsReady || privyKeys.length > 0 || hasKey || makingKeyFor.has(id) || keyTries.current >= 3) return;
    makingKeyFor.add(id);
    keyTries.current += 1;
    void createWallet()
      .then(() => undefined, () => {
        // Failed: free to try again in 3 s. (After a success it stays taken: Privy's user lists it a moment later.)
        makingKeyFor.delete(id);
        setTimeout(() => setKeyRetry((n) => n + 1), 3_000);
      });
  }, [user?.id, ready, authenticated, walletsReady, privyKeys.length, hasKey, createWallet, keyRetry]);
  // One Crux account, every chain: the same login also holds a Solana wallet (Privy embedded, behind the one account;
  // never shown as a separate account). Made here, after the login key exists (two creations at once can fail), for new
  // logins and logins from before alike; retried like the login key.
  const { wallets: solanaWallets, ready: solanaReady } = useSolanaWallets();
  const { createWallet: createSolanaWallet } = useCreateSolanaWallet();
  const hasSolanaKey = Boolean(
    user?.linkedAccounts.some((x) => x.type === "wallet" && "chainType" in x && x.chainType === "solana" && "walletClientType" in x && x.walletClientType === "privy"),
  );
  const solanaTries = useRef(0);
  const [solanaRetry, setSolanaRetry] = useState(0);
  useEffect(() => {
    const id = user?.id;
    if (!id || !ready || !authenticated || !solanaReady || !embedded || hasSolanaKey || solanaWallets.length > 0 || makingSolanaFor.has(id) || solanaTries.current >= 3) return;
    makingSolanaFor.add(id);
    solanaTries.current += 1;
    void createSolanaWallet().then(() => undefined, () => {
      makingSolanaFor.delete(id);
      setTimeout(() => setSolanaRetry((n) => n + 1), 3_000);
    });
  }, [user?.id, ready, authenticated, solanaReady, embedded, hasSolanaKey, solanaWallets.length, createSolanaWallet, solanaRetry]);
  // Once per Solana wallet: add Crux's server signer under its deposits-and-trades policy (the relay names both), so the
  // login's Solana buys, sells and cash moves can be signed. It used to be added only with the Savings Vault, so a new
  // login's first launch from Solana cash failed: "Privy wouldn't sign the move: 401" (founder 2026-12-07).
  const { addSigners } = useSigners();
  const solanaKey = user?.linkedAccounts.find((x) => x.type === "wallet" && "chainType" in x && x.chainType === "solana" && "walletClientType" in x && x.walletClientType === "privy");
  const solanaAddress = solanaKey && "address" in solanaKey ? solanaKey.address : null;
  const [signerRetry, setSignerRetry] = useState(0);
  useEffect(() => {
    if (!ready || !authenticated || !solanaAddress || signerAdding.has(solanaAddress)) return;
    try {
      if (localStorage.getItem(`crux.solsigner.${solanaAddress}`)) return;
    } catch {
      // Private mode: added again (Privy answers "already") each visit.
    }
    signerAdding.add(solanaAddress);
    void (async () => {
      const s = (await serverHealth()).solanaSigner as { signerId: string; policyId: string } | undefined;
      if (!s) return;
      try {
        await addSigners({ address: solanaAddress, signers: [{ signerId: s.signerId, policyIds: [s.policyId] }] });
      } catch (e) {
        if (!/already|exist|duplicate/i.test((e as Error).message ?? "")) throw e;
      }
      try {
        localStorage.setItem(`crux.solsigner.${solanaAddress}`, "1");
      } catch {}
    })().catch((e: Error) => {
      console.warn("Crux: Solana signer not added yet:", e.message);
      signerAdding.delete(solanaAddress);
      setTimeout(() => setSignerRetry((n) => n + 1), 30_000);
    });
  }, [ready, authenticated, solanaAddress, addSigners, signerRetry]);
  const owner = authenticated && embedded ? getAddress(embedded.address) : null;
  const on = { chainId: TESTNET.id } as const;

  // The first account factories exist on Base Sepolia only: without them (Base mainnet) V3 is the account.
  const accountOf = useReadContract({
    ...on,
    address: ACCOUNT_FACTORY ?? zeroAddress,
    abi: accountFactoryAbi,
    functionName: "accountOf",
    args: [owner ?? zeroAddress],
    query: { enabled: owner !== null && ACCOUNT_FACTORY !== null, staleTime: Infinity },
  });
  const v1 = owner && accountOf.data ? getAddress(accountOf.data) : null;
  // V2 takes over as soon as its factory exists on Base Sepolia.
  const v2Code = useBytecode({ ...on, address: ACCOUNT_FACTORY_V2 ?? zeroAddress, query: { enabled: ACCOUNT_FACTORY_V2 !== null, refetchInterval: (q) => (q.state.data ? false : 60_000) } });
  const v2Live = Boolean(v2Code.data && v2Code.data !== "0x");
  const accountOfV2 = useReadContract({
    ...on,
    address: ACCOUNT_FACTORY_V2 ?? zeroAddress,
    abi: accountFactoryAbi,
    functionName: "accountOf",
    args: [owner ?? zeroAddress],
    query: { enabled: owner !== null && v2Live, staleTime: Infinity },
  });
  const v2 = owner && v2Live && accountOfV2.data ? getAddress(accountOfV2.data) : null;
  // V3 (5afe, born bound) takes over as soon as its factory exists. Its address needs the withdrawal wallet, so it's
  // remembered per login key; the same key and wallet mine the same address on any device.
  const v3Code = useBytecode({ ...on, address: ACCOUNT_FACTORY_V3, query: { refetchInterval: (q) => (q.state.data ? false : 60_000) } });
  const v3Live = Boolean(v3Code.data && v3Code.data !== "0x");
  const [created, setCreated] = useState<{ owner: Address; v3: V3Account } | null>(null);
  // Read each render: a few bytes of localStorage, and always in step with the logged-in key.
  const stored = owner ? loadV3(owner) : null;
  const v3 = created && created.owner === owner ? created.v3 : stored;
  // Relay requests about the account carry its salt fields (lib/account.ts accountFields); registering is idempotent.
  if (v3) rememberV3(v3);
  const createV3 = async (withdrawalAddress: Address) => {
    if (!owner) throw new Error("Your login key is still being set up. Try again in a moment.");
    const mined = await mineAccountV3(owner, withdrawalAddress);
    try {
      localStorage.setItem(v3Key(owner), JSON.stringify({ ...mined, nonce: mined.nonce.toString() }));
    } catch {
      // Private mode: it lasts this visit, and the same wallet gives the same address next time.
    }
    setCreated({ owner, v3: mined });
  };
  // The previous 5afe account: readable and withdrawable, never traded from again. Saved in this browser, or looked up
  // on-chain once per login when it isn't (another device, cleared storage), then saved.
  const savedPrevious = owner && ACCOUNT_FACTORY_V3_PREVIOUS ? loadV3(owner, previousKey) : null;
  const nonePrevious = owner !== null && knownNone(owner);
  const [lookup, setLookup] = useState<{ owner: Address; v3: V3Account | null } | null>(null);
  const lookedFor = useRef<Address | null>(null);
  useEffect(() => {
    if (!owner || !client || !ACCOUNT_FACTORY_V3_PREVIOUS || savedPrevious || nonePrevious || lookedFor.current === owner) return;
    lookedFor.current = owner;
    void previousAccountOf(client as never, owner)
      .then((found) => {
        try {
          if (found) localStorage.setItem(previousKey(owner), JSON.stringify({ ...found, nonce: found.nonce.toString() }));
          else localStorage.setItem(noPreviousKey(owner), "1");
        } catch {
          // Private mode: looked up again next visit.
        }
        setLookup({ owner, v3: found });
      })
      .catch(() => {
        lookedFor.current = null; // the next render tries again
      });
  }, [owner, client, savedPrevious, nonePrevious]);
  const previous = savedPrevious ?? (lookup && lookup.owner === owner ? lookup.v3 : null);
  // Still finding out whether there's a previous account: no setup form yet (it would ask for a wallet already chosen).
  const lookingUp = Boolean(owner && ACCOUNT_FACTORY_V3_PREVIOUS && !savedPrevious && !nonePrevious && !(lookup && lookup.owner === owner));
  if (previous) rememberV3(previous);
  // A trader who already chose their withdrawal wallet gets the new account with it, silently: no setup step again.
  const autoMined = useRef(false);
  useEffect(() => {
    if (!v3Live || !owner || v3 || !previous || autoMined.current) return;
    autoMined.current = true;
    void createV3(previous.withdrawalAddress).catch(() => {
      autoMined.current = false;
    });
    // createV3 is recreated each render; the guard above runs it once per login.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v3Live, owner, v3, previous?.account]);
  const mine = v3Live && v3 ? v3.account : null;
  const account = v3Live ? mine : v2Live ? v2 : v1;
  const older = (
    v3Live
      ? [previous ? { account: previous.account, label: "previous" as const } : null, v2Live && v2 ? { account: v2, label: "V2" as const } : null, v1 ? { account: v1, label: "V1" as const } : null]
      : [v2Live && v1 ? { account: v1, label: "V1" as const } : null]
  ).filter((x): x is { account: Address; label: "V1" | "V2" | "previous" } => x !== null);
  const legacyReads = useReadContracts({
    contracts: older.flatMap((o) => [
      { ...on, address: TESTNET_USDC, abi: erc20Abi, functionName: "balanceOf", args: [o.account] } as const,
      { ...on, address: o.account, abi: cruxAccountAbi, functionName: "withdrawalAddress" } as const,
    ]),
    query: { enabled: older.length > 0, refetchInterval: 15_000 },
  });
  const code = useBytecode({ ...on, address: account ?? zeroAddress, query: { enabled: account !== null, refetchInterval: (q) => (q.state.data ? false : 10_000) } });
  const deployed = Boolean(code.data && code.data !== "0x");

  const state = useReadContracts({
    contracts: [
      { ...on, address: account ?? zeroAddress, abi: cruxAccountAbi, functionName: "withdrawalAddress" },
      { ...on, address: account ?? zeroAddress, abi: cruxAccountAbi, functionName: "pendingWithdrawalAddress" },
      { ...on, address: account ?? zeroAddress, abi: cruxAccountAbi, functionName: "withdrawalChangeEta" },
    ],
    query: { enabled: deployed, refetchInterval: 15_000 },
  });
  const usdc = useReadContract({
    ...on,
    address: TESTNET_USDC,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [account ?? zeroAddress],
    query: { enabled: account !== null, refetchInterval: 10_000 },
  });

  const nonZero = (a: unknown) => (typeof a === "string" && a !== zeroAddress ? getAddress(a) : null);
  const eta = state.data?.[2]?.result;

  const sign = useMemo<AccountSigner | null>(() => {
    if (!owner) return null;
    return async (t) => {
      // Privy takes eth_signTypedData_v4 JSON: numbers as decimal strings, the domain type spelled out.
      const message = plain(t.message);
      const { signature } = await signTypedData(
        { domain: t.domain, types: { EIP712Domain: EIP712_DOMAIN, ...t.types }, primaryType: t.primaryType, message } as never,
        { uiOptions: { showWalletUIs: false }, address: owner },
      );
      return signature as Hex;
    };
  }, [owner, signTypedData]);

  const refresh = useCallback(() => {
    void code.refetch();
    void state.refetch();
    void usdc.refetch();
  }, [code, state, usdc]);

  const label = user?.email?.address ?? (user?.google?.email ? user.google.email : null);

  // The browser tests' stand-in account (lib/testOverrides; test build only): logged in, deployed, bound, funded.
  const fake = testOverride("account");
  if (fake) {
    const key = privateKeyToAccount(fake.ownerKey);
    return {
      ready: true,
      loggedIn: true,
      label: "test@crux.test",
      login: () => {},
      logout: async () => {},
      owner: key.address,
      account: fake.account,
      deployed: true,
      withdrawalAddress: fake.withdrawalAddress,
      pendingWithdrawalAddress: null,
      withdrawalChangeEta: null,
      usdc: fake.usdc,
      v2: true,
      v3: fake.account ? { account: fake.account, withdrawalAddress: fake.withdrawalAddress, nonce: BigInt(0) } : null,
      setup: { needed: false, suggested: null, create: async () => {} },
      legacy: [],
      launchAccount: fake.account,
      sign: (t) => key.signTypedData(t as never),
      refresh: () => {},
    };
  }

  return {
    ready,
    loggedIn: authenticated,
    label,
    login,
    logout,
    owner,
    account,
    deployed,
    // A V3 account is born bound: its withdrawal wallet is known before it's deployed.
    withdrawalAddress: deployed ? nonZero(state.data?.[0]?.result) : v3Live && v3 ? v3.withdrawalAddress : null,
    pendingWithdrawalAddress: deployed ? nonZero(state.data?.[1]?.result) : null,
    withdrawalChangeEta: deployed && eta ? Number(eta) || null : null,
    usdc: usdc.data ?? null,
    v2: v3Live ? mine !== null : v2Live && v2 !== null,
    v3: v3Live ? v3 : null,
    setup: {
      // Not while the new account is being mined from the previous one's withdrawal wallet.
      needed: authenticated && owner !== null && v3Live && v3 === null && previous === null && !lookingUp,
      // The wallet the older accounts withdraw to: the same one keeps things simple.
      suggested: previous?.withdrawalAddress ?? older.map((_, i) => nonZero(legacyReads.data?.[i * 2 + 1]?.result)).find((x) => x !== null) ?? null,
      create: createV3,
    },
    legacy: older.map((o, i) => ({
      ...o,
      usdc: (legacyReads.data?.[i * 2]?.result as bigint | undefined) ?? null,
      withdrawalAddress: nonZero(legacyReads.data?.[i * 2 + 1]?.result),
    })),
    launchAccount: v3Live ? mine : v1,
    sign,
    refresh,
  };
}
