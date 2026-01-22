import { areEqual, isArray, isFunction, isMap, isObject, isSet } from '@aurelia/kernel';
import {
  AccessorType,
  connectable,
  type Collection,
  type ICoercionConfiguration,
  type IConnectable,
  type ICollectionSubscriber,
  type ICollectionSubscribable,
  type IObserver,
  type IObserverLocator,
  type IObserverRecord,
  type ISubscriber,
  type ISubscriberCollection,
  type ISubscriberRecord,
  type ISubscribable,
  type InterceptorFunc,
  ProxyObservable,
  queueTask,
  subscriberCollection,
} from '@aurelia/runtime';
import { normalizeDeepObserverConfig } from './config';
import type { DeepObserverConfig } from './types';

export interface DeepObserverHooks {
  readValue: () => unknown;
  writeValue?: (value: unknown) => void;
  observeSelf?: (connectable: IConnectable) => void;
}

export class DeepObserver implements IObserver, ISubscriberCollection, ISubscriber, ICollectionSubscriber {
  static {
    connectable(DeepObserver, null!);
    subscriberCollection(DeepObserver, null!);
  }

  public readonly type: AccessorType = AccessorType.Observer;
  public declare obs: IObserverRecord;
  public declare subs: ISubscriberRecord<ISubscriber>;
  public doNotCache = false;
  public declare observe: (obj: object, key: PropertyKey) => void;
  public declare observeCollection: (collection: Collection) => void;
  public declare subscribeTo: (subscribable: ISubscribable | ICollectionSubscribable) => void;

  private readonly _readValue: () => unknown;
  private readonly _writeValue?: (value: unknown) => void;
  private readonly _observeSelf?: (connectable: IConnectable) => void;
  private _config = normalizeDeepObserverConfig();

  private _started = false;
  private _queued = false;
  private _value: unknown = void 0;

  private _callback?: (newValue: unknown, oldValue: unknown) => void;
  private _propertyCallback?: (newValue: unknown, oldValue: unknown) => void;
  private _propertyCallbackContext?: object;

  private _coercer?: InterceptorFunc;
  private _coercionConfig?: ICoercionConfiguration;
  private _setter?: InterceptorFunc;

  public constructor(
    public readonly oL: IObserverLocator,
    hooks: DeepObserverHooks,
    config?: DeepObserverConfig,
    initialValue?: unknown,
    hasInitialValue: boolean = false,
    setter?: InterceptorFunc,
  ) {
    this._readValue = hooks.readValue;
    this._writeValue = hooks.writeValue;
    this._observeSelf = hooks.observeSelf;
    this._config = normalizeDeepObserverConfig(config);
    this._setter = setter;

    this._value = hasInitialValue ? initialValue : this._readValue();
  }

  public getValue(): unknown {
    if (!this._started) {
      return this._readValue();
    }
    return this._value;
  }

  public setValue(newValue: unknown): void {
    if (this._setter != null) {
      newValue = this._setter(newValue, this._coercionConfig);
    }
    if (this._coercer != null) {
      newValue = this._coercer(newValue, this._coercionConfig);
    }
    const oldValue = this._value;
    if (areEqual(newValue, oldValue)) {
      this._value = newValue;
      return;
    }
    this._writeValue?.(newValue);
    this._value = newValue;

    if (this._started) {
      this._collect();
      this._notify(newValue, oldValue);
    } else {
      this._notifyPropertyCallback(newValue, oldValue);
    }
  }

  public useCallback(callback: (newValue: unknown, oldValue: unknown) => void): boolean {
    this._callback = callback;
    this.start();
    return true;
  }

  public useCoercer(coercer: InterceptorFunc, coercionConfig?: ICoercionConfiguration | undefined): boolean {
    this._coercer = coercer;
    this._coercionConfig = coercionConfig;
    this.start();
    return true;
  }

  public useFlush(flush: 'sync' | 'async'): boolean {
    this._config.flush = flush;
    return true;
  }

  public subscribe(subscriber: ISubscriber): void {
    if (this.subs.add(subscriber) && this.subs.count === 1) {
      this.start();
    }
  }

  public unsubscribe(subscriber: ISubscriber): void {
    if (this.subs.remove(subscriber) && this.subs.count === 0) {
      if (this._callback == null && this._propertyCallback == null) {
        this.stop();
      }
    }
  }

  public handleChange(): void {
    if (!this._started) return;
    this._queueFlush();
  }

  public handleCollectionChange(): void {
    if (!this._started) return;
    this._queueFlush();
  }

  public setPropertyCallback(callback: ((newValue: unknown, oldValue: unknown) => void) | undefined, context?: object): void {
    this._propertyCallback = callback;
    this._propertyCallbackContext = context;
    if (callback != null) {
      this.start();
    }
  }

  public start(): void {
    if (this._started) return;
    this._started = true;
    this._value = this._readValue();
    this._collect();
  }

  public stop(): void {
    if (!this._started) return;
    this._started = false;
    this.obs.clearAll();
  }

  private _queueFlush(): void {
    if (this._config.flush === 'sync') {
      this._flush();
      return;
    }

    if (this._queued) return;
    this._queued = true;
    queueTask(() => {
      this._queued = false;
      this._flush();
    });
  }

  private _flush(): void {
    if (!this._started) return;
    const oldValue = this._value;
    const newValue = this._readValue();
    this._value = newValue;
    this._collect();
    this._notify(newValue, oldValue);
  }

  private _notify(newValue: unknown, oldValue: unknown): void {
    this.subs.notifyDirty();
    this.subs.notify(newValue, oldValue);
    this._callback?.(newValue, oldValue);
    this._notifyPropertyCallback(newValue, oldValue);
  }

  private _notifyPropertyCallback(newValue: unknown, oldValue: unknown): void {
    if (this._propertyCallback != null) {
      this._propertyCallback.call(this._propertyCallbackContext ?? null, newValue, oldValue);
    }
  }

  private _collect(): void {
    this.obs.version++;
    this._observeSelf?.(this);

    const visited = new WeakSet<object>();
    this._walk(this._value, 0, visited);

    this.obs.clear();
  }

  private _walk(value: unknown, depth: number, visited: WeakSet<object>): void {
    const raw = this._config.unwrapProxy ? ProxyObservable.unwrap(value) : value;
    if (!isObject(raw)) return;
    if (visited.has(raw)) return;
    if (depth >= this._config.maxDepth) return;

    visited.add(raw);

    if (isArray(raw)) {
      this.observeCollection(raw);
      if (this._config.observeArrayIndices) {
        for (let i = 0; i < raw.length; i++) {
          this.observe(raw, i);
          this._walk(raw[i], depth + 1, visited);
        }
      } else {
        for (let i = 0; i < raw.length; i++) {
          this._walk(raw[i], depth + 1, visited);
        }
      }
      return;
    }

    if (isMap(raw)) {
      this.observeCollection(raw);
      for (const [k, v] of raw) {
        if (this._config.observeMapKeys) {
          this._walk(k, depth + 1, visited);
        }
        this._walk(v, depth + 1, visited);
      }
      return;
    }

    if (isSet(raw)) {
      this.observeCollection(raw);
      for (const v of raw) {
        this._walk(v, depth + 1, visited);
      }
      return;
    }

    const keys = this._config.observeNonEnumerable
      ? Reflect.ownKeys(raw)
      : this._getEnumerableKeys(raw);

    for (const key of keys) {
      if (this._config.shouldIgnore(key, raw, depth)) {
        continue;
      }
      this.observe(raw, key);
      this._walk((raw as Record<PropertyKey, unknown>)[key], depth + 1, visited);
    }
  }

  private _getEnumerableKeys(obj: object): PropertyKey[] {
    if (!this._config.includeSymbols) {
      return Object.keys(obj);
    }
    const keys = Object.keys(obj) as PropertyKey[];
    const symbols = Object.getOwnPropertySymbols(obj);
    if (symbols.length > 0) {
      for (const sym of symbols) {
        const descriptor = Object.getOwnPropertyDescriptor(obj, sym);
        if (descriptor?.enumerable) {
          keys.push(sym);
        }
      }
    }
    return keys;
  }
}

export function createDeepObserver(
  oL: IObserverLocator,
  hooks: DeepObserverHooks,
  config?: DeepObserverConfig,
  initialValue?: unknown,
  hasInitialValue: boolean = false,
  setter?: InterceptorFunc,
): DeepObserver {
  return new DeepObserver(oL, hooks, config, initialValue, hasInitialValue, setter);
}

export function isDeepObserver(value: unknown): value is DeepObserver {
  return value instanceof DeepObserver;
}

export function isDeepObserverEnabled(config?: DeepObserverConfig): boolean {
  if (config?.maxDepth === 0) return false;
  return true;
}

export function shouldStartDeepObservation(callback?: unknown): boolean {
  return isFunction(callback);
}
