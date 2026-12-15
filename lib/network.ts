// The network the site runs on, in one place: NEXT_PUBLIC_NETWORK=base-sepolia (the default) or base-mainnet. Every
// Base chain id, token, Uniswap and Crux contract address the site uses comes from here; the NEXT_PUBLIC_CRUX_* env vars
// still override single addresses, as before. Mirrors crux-solver scripts/network.ts.
//
// Base mainnet: the Crux contracts aren't deployed there yet, so their entries are empty, and a build with
// NEXT_PUBLIC_NETWORK=base-mainnet stops at the first one the site needs (need()), naming it, instead of quietly using
// a Base Sepolia address.
import { getAddress, type Address } from "viem";
import { base, baseSepolia } from "viem/chains";

export type NetworkName = "base-sepolia" | "base-mainnet";

export type Network = {
  name: NetworkName;
  chain: typeof base | typeof baseSepolia;
  /** As people read it: "Base Sepolia", "Base". */
  label: string;
  explorer: string;
  testnet: boolean;
  usdc: Address;
  permit2: Address;
  weth: Address;
  uniswap: { v2Factory: Address; v2Router: Address; v3Factory: Address; v3Router: Address; v3Quoter: Address };
  crux: {
    settlerV3?: Address;
    settlerV4?: Address;
    destinationV2?: Address;
    /** CruxDestinationSettler (v1): where v1 and v2 settlers' orders were filled. */
    legacyDestination?: Address;
    factoryV4?: Address;
    factoryV5?: Address;
    factoryV6?: Address;
    factoryV7?: Address;
    factoryV8?: Address;
    factoryV9?: Address;
    routerV9?: Address;
    accountFactory?: Address;
    accountFactoryV2?: Address;
    accountFactoryV3?: Address;
    /** The 5afe account factory before the current one (one-account move, 2026-11-17): its accounts can only withdraw. */
    accountFactoryV3Previous?: Address;
    /** The block the current 5afe factory was deployed in: where looking up a login's account there starts. */
    accountFactoryV3DeployBlock?: bigint;
    /** The block that previous factory was deployed in: where looking up a login's account there starts. */
    accountFactoryV3PreviousDeployBlock?: bigint;
    /** The EIP-712 verifyingContract of alert and layout signatures (any fixed address; the solver's is the same). */
    signingDomain?: Address;
    /** CruxFillProver: the only sender origin settlers accept fill proofs from. */
    prover?: Address;
    solver?: Address;
    /** Solver wallets Crux used before a key rotation. */
    retiredSolvers: Address[];
  };
  /** Curated markets' extra tokens (LINK is a Base Sepolia test token). */
  tokens: { link?: Address };
};

const a = (s: string) => getAddress(s);

const BASE_SEPOLIA: Network = {
  name: "base-sepolia",
  chain: baseSepolia,
  label: "Base Sepolia",
  explorer: "https://sepolia.basescan.org",
  testnet: true,
  usdc: a("0x036CbD53842c5426634e7929541eC2318f3dCF7e"),
  permit2: a("0x000000000022D473030F116dDEE9F6B43aC78BA3"),
  weth: a("0x4200000000000000000000000000000000000006"),
  uniswap: {
    v2Factory: a("0x7Ae58f10f7849cA6F5fB71b7f45CB416c9204b1e"),
    v2Router: a("0x1689E7B1F10000AE47eBfE339a4f69dECd19F602"),
    v3Factory: a("0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24"),
    v3Router: a("0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4"),
    v3Quoter: a("0xC5290058841028F1614F3A6F0F5816cAd0df5E27"),
  },
  crux: {
    settlerV3: a("0xC3BE6a2F3D82DdAba03Fb965bd08f5113354f44C"),
    settlerV4: a("0x399147a5960A120A3b8b89A33a30500a561145D9"),
    destinationV2: a("0x62e5ed6BC2f604fad76152045559805c11D1cdf4"),
    legacyDestination: a("0x300a835939D2beBed59C543470DCD9a9c8065822"),
    factoryV4: a("0x91f65efc87792798dfba69ee191fb4e3a8500d91"),
    factoryV5: a("0x87E39E29a8659DB2891358Ba56aA3BE899c130D9"),
    factoryV6: a("0xD07fBb34076D88d2391E831aABfd40AcA3F57940"),
    factoryV7: a("0xeacB98371D5597c20A9ECDf6f09726817489722e"),
    factoryV8: a("0xdB9f226fb44D5E8d25e2aACA4f7080c83011CfB5"),
    // Bound to CruxAccountFactoryV5 (2026-11-18). Retired: 0x7E66…05fA (FactoryV4 accounts), 0x4a28…d8e7 (the first).
    factoryV9: a("0x5091Bc334D9F4acc1A5Ed1AeC5DE49F4873e66d9"),
    routerV9: a("0xd64bc663a58EB51C5650CcEf424DD44aaBbbc3F2"),
    accountFactory: a("0xDdB0DF1CfcdEd073A72A489351f22cfF646f8C6E"),
    accountFactoryV2: a("0xf8962965f04e20B95dAdD931fDe00121906a97DC"),
    // CruxAccountFactoryV5 since 2026-11-18 (same interface; accounts add withdrawals on the network you pick). The
    // previous one, FactoryV4 (0x1904…a377), stays readable so its money can be moved; V3's (0xBD7A…12DF) is retired.
    accountFactoryV3: a("0x510F86D29D166242b59D2c2C2afd40759a7CBd26"),
    accountFactoryV3Previous: a("0x19049da3A3834A5d65305f9271BFa290E56ea377"),
    accountFactoryV3PreviousDeployBlock: BigInt(59676567),
    accountFactoryV3DeployBlock: BigInt(60318758),
    signingDomain: a("0xf8962965f04e20B95dAdD931fDe00121906a97DC"),
    prover: a("0x7cb1aDd4975CbF1a5a3FA4fd60F11b010E4b29e8"),
    solver: a("0xDEbbE137f2AB252e28d1070F687010C0909d0492"),
    retiredSolvers: [a("0x69E422d3Cca945a44210684b57F85f556212AD67")],
  },
  tokens: { link: a("0xE4aB69C077896252FAFBD49EFD26B5D171A32410") },
};

/**
 * Base mainnet. Token, Permit2 and Uniswap addresses verified on-chain 2026-11-14 (mainnet.base.org; see crux-solver
 * scripts/network.ts). The Crux contracts are empty until they're deployed (set them here, or by NEXT_PUBLIC_CRUX_*).
 */
const BASE_MAINNET: Network = {
  name: "base-mainnet",
  chain: base,
  label: "Base",
  explorer: "https://basescan.org",
  testnet: false,
  usdc: a("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"),
  permit2: a("0x000000000022D473030F116dDEE9F6B43aC78BA3"),
  weth: a("0x4200000000000000000000000000000000000006"),
  uniswap: {
    v2Factory: a("0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6"),
    v2Router: a("0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24"),
    v3Factory: a("0x33128a8fC17869897dcE68Ed026d694621f6FDfD"),
    v3Router: a("0x2626664c2603336E57B271c5C0b26F421741e481"),
    v3Quoter: a("0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a"),
  },
  // DeployMainnet (2026-11-19, block 59195558) and DeployMainnetAccountsV5 (2026-11-19, block 59502673). The first V9
  // factory 0xA36E…89fB (CruxAccountV2 accounts, $20 beta graduation) is the showcase's and isn't listed here.
  crux: {
    // Fill guard (2026-12-15): the guarded settler and its destination, where only Crux's fillers fill. The first pair
    // (0x57Da…cD63 / 0x3a74…9d13) had open fills and takes no new sessions.
    settlerV4: a("0x6D9c7DE77272E97f709c915eDE5e0990168255E7"),
    destinationV2: a("0x8E224e4E5Ff651f272DBAa0A76dB4386a08514F7"),
    factoryV9: a("0x84f918e07FeD33027F27808BbF894c39F1180fB7"),
    routerV9: a("0x7B3F9F373C9c273014A42765FE62C80F8586Dd8d"),
    // CruxAccountFactoryV6 (accounts trade through the guarded settler); the one before it still finds old accounts.
    accountFactoryV3: a("0x2C84a075C95b1Ea276c134b1b724aA72A23e7071"),
    accountFactoryV3DeployBlock: BigInt(70762042),
    accountFactoryV3Previous: a("0x94B774625bE883F8d6Cf0097cc664155da303Dc1"),
    accountFactoryV3PreviousDeployBlock: BigInt(59502673),
    signingDomain: a("0xf8962965f04e20B95dAdD931fDe00121906a97DC"),
    prover: a("0x5c0f8603d52aa099d3aeabafc9d37d2b5d4c4feb"),
    solver: a("0xDEbbE137f2AB252e28d1070F687010C0909d0492"),
    retiredSolvers: [],
  },
  tokens: {},
};

export const NETWORKS: Record<NetworkName, Network> = { "base-sepolia": BASE_SEPOLIA, "base-mainnet": BASE_MAINNET };

/** The network for NEXT_PUBLIC_NETWORK's value (base-sepolia when unset); anything else is refused. */
export function networkFrom(value: string | undefined): Network {
  const name = (value?.trim() || "base-sepolia").toLowerCase();
  if (name === "base-sepolia" || name === "base-mainnet") return NETWORKS[name];
  throw new Error(`NEXT_PUBLIC_NETWORK must be base-sepolia or base-mainnet, not "${value}"`);
}

/** The network this build runs on (written out literally so Next.js inlines it). */
export const NETWORK = networkFrom(process.env.NEXT_PUBLIC_NETWORK);

/**
 * This network's Base RPCs, an override first. Testnet keeps its NEXT_PUBLIC_BASE_SEPOLIA_* overrides; mainnet reads
 * NEXT_PUBLIC_BASE_RPC / _LOGS_RPC / _WSS. Never one network's node for the other's contracts.
 */
const env = (v: string | undefined) => (v?.trim() ? v.trim() : undefined);
const only = (xs: (string | undefined)[]) => xs.filter((x): x is string => Boolean(x));
/** The override a build sets for its Base node (a fork, a paid key), if any. */
export const BASE_RPC_OVERRIDE = NETWORK.testnet ? env(process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC) : env(process.env.NEXT_PUBLIC_BASE_RPC);
/** Reads: the override, then public nodes. */
export const BASE_RPCS: string[] = NETWORK.testnet
  ? only([BASE_RPC_OVERRIDE, "https://sepolia.base.org", "https://base-sepolia-rpc.publicnode.com", "https://base-sepolia.gateway.tenderly.co"])
  : only([BASE_RPC_OVERRIDE, "https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://base.gateway.tenderly.co"]);
/** Wide eth_getLogs ranges (the official node caps them at a few hundred blocks). */
export const BASE_LOGS_RPCS: string[] = NETWORK.testnet
  ? only([env(process.env.NEXT_PUBLIC_BASE_SEPOLIA_LOGS_RPC), "https://base-sepolia-rpc.publicnode.com", "https://base-sepolia.gateway.tenderly.co"])
  : only([env(process.env.NEXT_PUBLIC_BASE_LOGS_RPC), "https://base-rpc.publicnode.com", "https://base.gateway.tenderly.co"]);
/** Pushed logs and blocks. */
export const BASE_WSS: string = NETWORK.testnet
  ? (env(process.env.NEXT_PUBLIC_BASE_SEPOLIA_WSS) ?? "wss://base-sepolia-rpc.publicnode.com")
  : (env(process.env.NEXT_PUBLIC_BASE_WSS) ?? "wss://base-rpc.publicnode.com");

/**
 * `value` (an env override or this network's address); throws naming `what` when this network has none: a Crux
 * contract not deployed there yet.
 */
export function need(what: string, value: Address | null | undefined, network: Network = NETWORK): Address {
  if (!value) throw new Error(`${what} isn't deployed on ${network.label} yet: add it to lib/network.ts or set its NEXT_PUBLIC_CRUX_* variable`);
  return value;
}

/** CAIP-19 id of an ERC-20 on this network: "eip155:<chain>/erc20:<checksummed token>". */
export const caip19 = (token: Address, network: Network = NETWORK) => `eip155:${network.chain.id}/erc20:${getAddress(token)}`;

/** The network's name in copy: "Base Sepolia" on testnet, "Base" on mainnet. */
export const NETWORK_NAME = NETWORK.label;
/** The same where copy said "Base Sepolia testnet": "Base" alone on mainnet, so no testnet wording shows there. */
export const NETWORK_LONG = NETWORK.testnet ? `${NETWORK.label} testnet` : NETWORK.label;

/** Alerts' and layouts' EIP-712 domain contract: the solver's fallback (0x…01) where the network names none. */
export const SIGNING_DOMAIN: Address = NETWORK.crux.signingDomain ?? "0x0000000000000000000000000000000000000001";

/** True on Base Sepolia: testnet notices, faucets and the alpha guide show; on Base mainnet they don't. */
export const IS_TESTNET = NETWORK.testnet;
/** The dollar token in copy: "test USDC" on testnet, "USDC" on mainnet (and the capitalised forms). */
export const USDC_WORD = IS_TESTNET ? "test USDC" : "USDC";
export const USDC_WORD_CAP = IS_TESTNET ? "Test USDC" : "USDC";
/** Gas in copy: "test ETH" on testnet, "ETH" on mainnet. */
export const ETH_WORD = IS_TESTNET ? "test ETH" : "ETH";
export const ETH_WORD_CAP = IS_TESTNET ? "Test ETH" : "ETH";
/** Solana as an origin in copy: devnet on testnet, Solana itself on mainnet. */
export const SOLANA_NAME = IS_TESTNET ? "Solana devnet" : "Solana";
/**
 * Paying from Solana: its escrow program is a devnet one, so it's offered on testnet, and on mainnet only once a
 * mainnet program is named (NEXT_PUBLIC_CRUX_SOLANA_ESCROW).
 */
export const SOLANA_LIVE = IS_TESTNET || Boolean(process.env.NEXT_PUBLIC_CRUX_SOLANA_ESCROW);
