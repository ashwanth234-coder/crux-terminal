import { getContractAddress, keccak256, type Address, type Hex } from "viem";

/**
 * The 5afe account `factory` gives this owner for that withdrawal wallet and nonce (its clone of the factory's first
 * contract, at CREATE2 salt keccak256(abi.encode(owner, withdrawalAddress, nonce))): what mineAccountV3 finds.
 */
export function predictAccountV3(factory: Address, owner: Address, withdrawalAddress: Address, nonce: bigint): Address {
  const implementation = getContractAddress({ from: factory, nonce: BigInt(1) });
  const clone = `0x3d602d80600a3d3981f3363d3d373d3d3d363d73${implementation.slice(2).toLowerCase()}5af43d82803e903d91602b57fd5bf3` as Hex;
  const salt = keccak256(`0x${owner.slice(2).toLowerCase().padStart(64, "0")}${withdrawalAddress.slice(2).toLowerCase().padStart(64, "0")}${nonce.toString(16).padStart(64, "0")}`);
  return getContractAddress({ opcode: "CREATE2", from: factory, salt, bytecodeHash: keccak256(clone) });
}
