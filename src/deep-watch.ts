import { isFunction, isString } from '@aurelia/kernel';
import {
  type IConnectable,
  type IEffect,
  type IObserver,
} from '@aurelia/runtime';
import { createDeepObserver } from './deep-observer';
import { resolveDeepObserverLocator } from './observer-locator';
import type { DeepWatchOptions } from './types';

export function watchDeep<T extends object, R>(
  obj: T,
  getterOrExpression: string | ((obj: T, watcher: IConnectable) => R),
  callback: (value: R, oldValue: R | undefined) => unknown,
  options?: DeepWatchOptions,
): IEffect {
  const oL = resolveDeepObserverLocator();
  const baseObserver = isString(getterOrExpression)
    ? oL.getExpressionObserver(obj, getterOrExpression)
    : oL.getObserver(obj, getterOrExpression as (obj: T, watcher: IConnectable) => R);

  const deepObserver = createDeepObserver(oL, {
    readValue: () => baseObserver.getValue(),
    observeSelf: (connectable) => connectable.subscribeTo(baseObserver as IObserver),
  }, options);

  let running = false;
  let cleanup: (() => void) | undefined;

  const handleChange = (value: unknown, oldValue: unknown) => {
    cleanup?.();
    cleanup = void 0;
    const result = callback(value as R, oldValue as R | undefined);
    if (isFunction(result)) {
      cleanup = result as () => void;
    }
  };

  const subscriber = { handleChange };

  const run = () => {
    if (running) return;
    running = true;
    deepObserver.subscribe(subscriber);
    if (options?.immediate !== false) {
      handleChange(deepObserver.getValue(), undefined);
    }
  };

  const stop = () => {
    if (!running) return;
    running = false;
    deepObserver.unsubscribe(subscriber);
    cleanup?.();
    cleanup = void 0;
  };

  if (options?.immediate !== false) {
    run();
  }

  return { run, stop };
}
