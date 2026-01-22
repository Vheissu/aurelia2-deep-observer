# aurelia2-deep-observer

Deep observation utilities for Aurelia 2 built on top of the framework’s own observation system. Provides a decorator for deep-observed fields, a deep watch helper, and configurable traversal/perf controls.

## Features

- **Deep observation of nested objects/arrays/maps/sets** using Aurelia’s observer/collection observers.
- **Decorator-first DX** with `@deepObservable` matching Aurelia’s `@observable` semantics.
- **Configurable traversal**: max depth, array index observation, map key traversal, ignore rules, and more.
- **Performance controls**: choose sync vs async flush, cap depth, skip array index tracking, ignore paths.
- **No mocks required**: works with real Aurelia runtime services.

## Install

```bash
npm install aurelia2-deep-observer @aurelia/runtime@2.0.0-rc.0 @aurelia/kernel@2.0.0-rc.0
```

> This library expects Aurelia 2 **rc0** packages. It uses the **TC39 decorators** standard (no legacy decorators).

## Quick Start

### Decorator usage

```ts
import { deepObservable } from 'aurelia2-deep-observer';

export class TodoState {
  @deepObservable
  public model = {
    title: 'Hello',
    items: [{ done: false }],
  };

  public modelChanged(newValue: unknown, oldValue: unknown) {
    // For deep changes, newValue/oldValue are the same reference.
    // Use this callback as a notification signal.
  }
}
```

### Watch helper

```ts
import { watchDeep } from 'aurelia2-deep-observer';

const state = { config: { theme: { name: 'light' } } };

const effect = watchDeep(
  state,
  s => s.config,
  (value, oldValue) => {
    // called immediately and on deep changes
  },
  { flush: 'async' }
);

// later
// effect.stop();
```

## Runtime Integration

In a real Aurelia app, the active DI container is available and the library will resolve the observer locator automatically.

If you are using these helpers **outside** a running Aurelia app (tests, scripts, non-Aurelia usage), you can set a fallback observer locator:

```ts
import { DI, Registration } from '@aurelia/kernel';
import { Platform } from '@aurelia/platform';
import { DirtyChecker, IObserverLocator } from '@aurelia/runtime';
import { setDeepObserverLocator } from 'aurelia2-deep-observer';

const container = DI.createContainer();
Registration.instance(IPlatform, Platform.getOrCreate(globalThis)).register(container);
DirtyChecker.register(container);

const locator = container.get(IObserverLocator);
setDeepObserverLocator(locator);
```

## API

### `@deepObservable`
A decorator similar to Aurelia’s `@observable`, but with deep observation.

```ts
import { deepObservable } from 'aurelia2-deep-observer';

class Model {
  @deepObservable({ maxDepth: 2, observeArrayIndices: false })
  public state = { items: [{ id: 1 }] };

  public stateChanged(newValue: unknown, oldValue: unknown) {
    // called on deep changes as well
  }
}
```

**Decorator options** (`DeepObservableDefinition`):

- `name?: PropertyKey` — for class decorator usage (rare; similar to `@observable('prop')`).
- `callback?: PropertyKey` — change handler name (default: `<propName>Changed`).
- `set?: InterceptorFunc` — value interceptor/coercer for assignments.
- All deep observer config options below.

### `watchDeep(obj, getterOrExpression, callback, options?)`
Deep watch a getter or expression. The callback runs immediately by default and then whenever any deep dependency changes.

```ts
const effect = watchDeep(
  viewModel,
  vm => vm.settings,
  (value, oldValue) => {
    // Called when any nested property in settings changes
  },
  { maxDepth: 3, flush: 'async' }
);
```

**Parameters**:

- `obj`: the root object for observation.
- `getterOrExpression`: function `(obj, watcher) => value` or an expression string.
- `callback(value, oldValue)`: called on change; for deep changes value/oldValue may be the same reference.
- `options`: deep config + `immediate` flag.

### Global defaults

```ts
import { configureDeepObserverDefaults } from 'aurelia2-deep-observer';

configureDeepObserverDefaults({
  maxDepth: 4,
  observeArrayIndices: false,
  ignore: (key, obj, depth) => key === 'largeCache',
});
```

### Config options (`DeepObserverConfig` / `DeepWatchOptions`)

- `maxDepth?: number` — traversal depth (root is 0). `0` disables deep traversal.
- `unwrapProxy?: boolean` — unwrap Aurelia `ProxyObservable` values before traversal (default `true`).
- `observeArrayIndices?: boolean` — observe `arr[i]` assignments (default `true`).
- `observeMapKeys?: boolean` — traverse map keys as well as values (default `false`).
- `observeNonEnumerable?: boolean` — include non-enumerable properties (default `false`).
- `includeSymbols?: boolean` — include enumerable symbol keys (default `false`).
- `flush?: 'sync' | 'async'` — schedule change delivery using Aurelia queue (default `sync`).
- `ignore?: DeepObserverIgnore` — skip keys (array, set, or predicate).
- `immediate?: boolean` (watch only) — call callback on start (default `true`).

`ignore` supports:

```ts
ignore: ['internal', '$observers']
// or
ignore: new Set([Symbol.for('skip')])
// or
ignore: (key, obj, depth) => key === 'skipMe'
```

### `setDeepObserverLocator(locator)`
Sets a fallback `IObserverLocator` for non-Aurelia contexts. In real Aurelia apps you typically do not need this.

## Behavior Notes & Performance Tips

- **Change callback values**: deep changes emit callbacks with the same object reference for `newValue` and `oldValue`. Use the callback as a notification signal rather than relying on ref equality.
- **New property additions**: if new keys are added to a nested object, they won’t be observed until the object is re-traversed (e.g., you reassign the parent property or another observed change triggers a re-collect).
- **Large arrays**: set `observeArrayIndices: false` to avoid observing every index; collection mutations (push/splice/etc.) still trigger.
- **Depth control**: `maxDepth` is the most effective perf knob for large graphs.
- **Map keys**: tracking map keys is off by default; enable only if your keys are mutable objects that you need to observe deeply.

## Development

```bash
npm test
npm run build
```

## License

MIT
