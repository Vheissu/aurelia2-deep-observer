import type { InterceptorFunc } from '@aurelia/runtime';

export type DeepObserverIgnore =
  | ReadonlyArray<PropertyKey>
  | ReadonlySet<PropertyKey>
  | ((key: PropertyKey, obj: object, depth: number) => boolean);

export interface DeepObserverConfig {
  /**
   * Maximum traversal depth (root object is depth 0). Set to 1 to observe direct properties only.
   */
  maxDepth?: number;
  /**
   * Unwrap Aurelia ProxyObservable values before traversing.
   */
  unwrapProxy?: boolean;
  /**
   * Observe array index assignments (arr[0] = x). Can be expensive for large arrays.
   */
  observeArrayIndices?: boolean;
  /**
   * Traverse map keys as well as values.
   */
  observeMapKeys?: boolean;
  /**
   * Traverse non-enumerable properties.
   */
  observeNonEnumerable?: boolean;
  /**
   * Include symbol keys when traversing enumerable properties.
   */
  includeSymbols?: boolean;
  /**
   * Configure batching for deep notifications.
   */
  flush?: 'sync' | 'async';
  /**
   * Ignore properties by key or predicate.
   */
  ignore?: DeepObserverIgnore;
}

export interface DeepWatchOptions extends DeepObserverConfig {
  /**
   * Call the callback immediately on start (default true).
   */
  immediate?: boolean;
}

export interface DeepObservableDefinition extends DeepObserverConfig {
  name?: PropertyKey;
  callback?: PropertyKey;
  set?: InterceptorFunc;
}
