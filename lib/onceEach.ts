/**
 * `read`, run once per key however many parts of the page ask, all sharing one answer. A failed read is forgotten, so
 * the next ask tries again.
 */
export function onceEach<T>(): (key: string, read: () => Promise<T>) => Promise<T> {
  const running = new Map<string, Promise<T>>();
  return (key, read) => {
    const known = running.get(key);
    if (known) return known;
    const mine = read();
    running.set(key, mine);
    mine.catch(() => running.delete(key));
    return mine;
  };
}
