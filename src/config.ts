/**
 * Privacy Pools v2 production deployment on BNB Chain (chainId 56).
 * Source: docs.privacypools.com/deployments/bnb (read 2026-12-25) and
 * verified live 2026-12-25: eth_getCode returns 141-byte proxy code for
 * PoolVault / Entrypoint / ASPRegistry via bsc-dataseed.binance.org and
 * bsc-rpc.publicnode.com. Addresses are deterministic — identical on
 * Ethereum mainnet and Citrea. Always re-read relayer details at runtime;
 * do not hand-copy processor addresses into a production flow.
 */
export const BNB_MAINNET = {
  chainId: 56,
  poolVault: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
  entrypoint: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
  keystore: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
  aspRegistry: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
  accessRouter: "0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160",
  privacyPoolRelay: "0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461",
  relaySwaps: "0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8",
  ppUSDT: "0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2",
  usdt: "0x55d398326f99059fF775485246999027B3197955",
  nativePlaceholder: "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
  aspUrl: "https://api-v2.0xbow.io",
  liveSince: "2026-09-01",
} as const;

export const BSC_TESTNET = { chainId: 97 } as const;

/** npm availability checked 2026-12-25 (npm view). */
export const SDK_PACKAGES = {
  privacyPoolsV2: { name: "@0xbow/privacy-pools-v2-sdk", versionChecked: "1.1.0", exists: true },
  privacyPoolsCoreSdkGuessed: { name: "@0xbow-io/privacy-pools-core-sdk", exists: false },
  hinkal: { name: "@hinkal/common", versionChecked: "0.4.2", exists: true },
} as const;
