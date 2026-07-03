/**
 * Generic binary heap with O(log n) insert, peek, extractTop, and remove-by-id.
 *
 * Uses a parallel index map (id → array index) so remove(orderId) avoids a linear scan.
 * Children indices: left = 2i+1, right = 2i+2, parent = floor((i-1)/2).
 */
export class BinaryHeap<T> {
  private heap: T[] = [];
  private idToIndex = new Map<string, number>();

  constructor(
    private readonly getId: (item: T) => string,
    private readonly compare: (a: T, b: T) => number,
  ) {}

  get size(): number {
    return this.heap.length;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  insert(item: T): void {
    this.heap.push(item);
    this.idToIndex.set(this.getId(item), this.heap.length - 1);
    this.bubbleUp(this.heap.length - 1);
  }

  extractTop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    this.idToIndex.delete(this.getId(top));
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.idToIndex.set(this.getId(last), 0);
      this.bubbleDown(0);
    }
    return top;
  }

  /** Remove a specific item by id. Returns the removed item or undefined. */
  remove(id: string): T | undefined {
    const index = this.idToIndex.get(id);
    if (index === undefined) return undefined;

    const removed = this.heap[index];
    const last = this.heap.pop()!;
    this.idToIndex.delete(id);

    if (index < this.heap.length) {
      this.heap[index] = last;
      this.idToIndex.set(this.getId(last), index);
      // Either direction may be needed after replacing a middle node.
      this.bubbleUp(index);
      this.bubbleDown(index);
    }
    return removed;
  }

  has(id: string): boolean {
    return this.idToIndex.has(id);
  }

  toArray(): T[] {
    return [...this.heap];
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.compare(this.heap[index], this.heap[parent]) >= 0) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  private bubbleDown(index: number): void {
    const length = this.heap.length;
    while (true) {
      const left = 2 * index + 1;
      const right = 2 * index + 2;
      let smallest = index;

      if (left < length && this.compare(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.compare(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === index) break;
      this.swap(index, smallest);
      index = smallest;
    }
  }

  private swap(i: number, j: number): void {
    [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]];
    this.idToIndex.set(this.getId(this.heap[i]), i);
    this.idToIndex.set(this.getId(this.heap[j]), j);
  }
}
