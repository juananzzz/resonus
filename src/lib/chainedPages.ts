/**
 * One paged list out of several, one after another, for libraries that can only
 * be asked one at a time. The caller sees a single list: full pages until the
 * last one.
 */
export function chainedPages<T>() {
  /** How long each list turned out to be, by the name of the whole. */
  const lengths = new Map<string, Map<string, number>>();
  return async function page(
    name: string,
    ids: string[],
    count: number,
    offset: number,
    fetchOne: (id: string, count: number, offset: number) => Promise<T[]>,
  ): Promise<T[]> {
    // Read again from the top: they may have grown or shrunk since.
    if (offset === 0) lengths.delete(name);
    const known = lengths.get(name) ?? new Map<string, number>();
    lengths.set(name, known);
    const out: T[] = [];
    /** Where in the list being asked the page starts. */
    let from = offset;
    for (const id of ids) {
      const length = known.get(id);
      if (length !== undefined && from >= length) {
        from -= length;
        continue;
      }
      const want = count - out.length;
      const got = await fetchOne(id, want, from);
      out.push(...got);
      if (got.length >= want) return out;
      let end = from + got.length;
      // Past its end without having seen where that was: walked to find out.
      if (got.length === 0 && from > 0) {
        for (end = 0; ; ) {
          const step = (await fetchOne(id, count, end)).length;
          end += step;
          if (step < count) break;
        }
      }
      known.set(id, end);
      from = Math.max(0, from - end);
    }
    return out;
  };
}
