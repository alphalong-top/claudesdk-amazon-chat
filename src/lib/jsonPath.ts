function tokenize(path: string): Array<string | number> {
  const trimmed = path.trim().replace(/^\$\.?/, "");
  if (!trimmed) return [];
  const tokens: Array<string | number> = [];
  for (const part of trimmed.split(".")) {
    const name = part.replace(/\[\d+\]/g, "");
    if (name) tokens.push(name);
    const matches = part.matchAll(/\[(\d+)\]/g);
    for (const match of matches) tokens.push(Number(match[1]));
  }
  return tokens;
}

export function lookupJsonPath(value: unknown, jsonPath: string): unknown {
  let current = value;
  for (const token of tokenize(jsonPath)) {
    if (typeof token === "number") {
      if (!Array.isArray(current)) return undefined;
      current = current[token];
      continue;
    }
    if (typeof current !== "object" || current === null || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}
