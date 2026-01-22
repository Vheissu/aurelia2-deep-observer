import type { DeepObserverConfig, DeepObserverIgnore } from './types';

const defaultIgnoreKeys = new Set<PropertyKey>(['__proto__', 'constructor', '$observers']);

export interface NormalizedDeepObserverConfig {
  maxDepth: number;
  unwrapProxy: boolean;
  observeArrayIndices: boolean;
  observeMapKeys: boolean;
  observeNonEnumerable: boolean;
  includeSymbols: boolean;
  flush: 'sync' | 'async';
  shouldIgnore: (key: PropertyKey, obj: object, depth: number) => boolean;
}

let globalDefaults: Required<Omit<DeepObserverConfig, 'ignore'>> = {
  maxDepth: Number.POSITIVE_INFINITY,
  unwrapProxy: true,
  observeArrayIndices: true,
  observeMapKeys: false,
  observeNonEnumerable: false,
  includeSymbols: false,
  flush: 'sync',
};
let globalIgnore: DeepObserverIgnore | undefined;

export function configureDeepObserverDefaults(config: DeepObserverConfig): void {
  const { ignore, ...rest } = config;
  globalDefaults = {
    ...globalDefaults,
    ...rest,
  };
  if (ignore !== undefined) {
    globalIgnore = ignore;
  }
}

export function getDeepObserverDefaults(): DeepObserverConfig {
  return {
    ...globalDefaults,
    ignore: globalIgnore,
  };
}

export function normalizeDeepObserverConfig(config?: DeepObserverConfig): NormalizedDeepObserverConfig {
  const merged = {
    ...globalDefaults,
    ...config,
  };
  const ignore = config?.ignore ?? globalIgnore;

  return {
    maxDepth: normalizeDepth(merged.maxDepth),
    unwrapProxy: merged.unwrapProxy ?? true,
    observeArrayIndices: merged.observeArrayIndices ?? true,
    observeMapKeys: merged.observeMapKeys ?? false,
    observeNonEnumerable: merged.observeNonEnumerable ?? false,
    includeSymbols: merged.includeSymbols ?? false,
    flush: merged.flush ?? 'sync',
    shouldIgnore: buildIgnore(ignore),
  };
}

function normalizeDepth(value: number | undefined): number {
  if (value == null) return Number.POSITIVE_INFINITY;
  if (value <= 0) return 0;
  return value;
}

function buildIgnore(ignore: DeepObserverIgnore | undefined) {
  if (ignore == null) {
    return (key: PropertyKey) => defaultIgnoreKeys.has(key);
  }
  if (typeof ignore === 'function') {
    return (key: PropertyKey, obj: object, depth: number) =>
      defaultIgnoreKeys.has(key) || ignore(key, obj, depth);
  }
  const set = new Set<PropertyKey>(defaultIgnoreKeys);
  if (Array.isArray(ignore)) {
    for (const key of ignore) set.add(key);
  } else {
    for (const key of ignore) set.add(key);
  }
  return (key: PropertyKey) => set.has(key);
}
