import { hash2, ZERO_LEAF } from "./hash.js";

export interface MerkleProof { leafIndex: number; siblings: bigint[]; root: bigint; }

/** Append-only binary Merkle tree (Poseidon pair hashing), fixed depth. */
export class MerkleTree {
  readonly depth: number;
  private leaves: bigint[] = [];
  private zeroHashes: bigint[];
  constructor(depth = 20) {
    if (depth < 1 || depth > 32) throw new Error("depth must be 1..32");
    this.depth = depth;
    this.zeroHashes = [ZERO_LEAF];
    for (let i = 1; i <= depth; i++) this.zeroHashes.push(hash2(this.zeroHashes[i - 1], this.zeroHashes[i - 1]));
  }
  get size(): number { return this.leaves.length; }
  get capacity(): number { return 2 ** this.depth; }
  insert(leaf: bigint): number {
    if (this.leaves.length >= this.capacity) throw new Error("tree full");
    this.leaves.push(leaf);
    return this.leaves.length - 1;
  }
  leafAt(i: number): bigint | undefined { return this.leaves[i]; }
  /** Copy of all leaves, for persistence (see store.ts). */
  exportLeaves(): bigint[] { return [...this.leaves]; }
  /** Rebuild a tree from persisted leaves; root is recomputed, never trusted. */
  static fromLeaves(depth: number, leaves: bigint[]): MerkleTree {
    const t = new MerkleTree(depth);
    for (const leaf of leaves) t.insert(leaf);
    return t;
  }
  indexOf(leaf: bigint): number { return this.leaves.indexOf(leaf); }
  root(): bigint { return this.nodeAt(this.depth, 0); }
  private nodeAt(level: number, index: number): bigint {
    if (level === 0) return this.leaves[index] ?? this.zeroHashes[0];
    const left = this.nodeAt(level - 1, index * 2);
    const right = this.nodeAt(level - 1, index * 2 + 1);
    // Prune fully-empty subtrees to the precomputed zero hash.
    if (left === this.zeroHashes[level - 1] && right === this.zeroHashes[level - 1]) return this.zeroHashes[level];
    return hash2(left, right);
  }
  proof(leafIndex: number): MerkleProof {
    if (leafIndex < 0 || leafIndex >= this.leaves.length) throw new Error("leaf index out of range");
    const siblings: bigint[] = [];
    let idx = leafIndex;
    for (let level = 0; level < this.depth; level++) {
      siblings.push(this.nodeAt(level, idx ^ 1));
      idx >>= 1;
    }
    return { leafIndex, siblings, root: this.root() };
  }
  static verify(leaf: bigint, proof: MerkleProof): boolean {
    let node = leaf;
    let idx = proof.leafIndex;
    for (const sib of proof.siblings) {
      node = idx % 2 === 0 ? hash2(node, sib) : hash2(sib, node);
      idx >>= 1;
    }
    return node === proof.root;
  }
}
