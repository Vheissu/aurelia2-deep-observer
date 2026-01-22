import { resolve } from '@aurelia/kernel';
import { IObserverLocator } from '@aurelia/runtime';

const observerLocatorKey = Symbol('au:deep-observer-locator');
let fallbackObserverLocator: IObserverLocator | null = null;

export function setDeepObserverLocator(locator: IObserverLocator): void {
  fallbackObserverLocator = locator;
}

export function getDeepObserverLocator(obj?: object): IObserverLocator | null {
  if (obj != null) {
    const existing = (obj as Record<PropertyKey, unknown>)[observerLocatorKey] as IObserverLocator | undefined;
    if (existing != null) return existing;
  }
  return fallbackObserverLocator;
}

export function captureObserverLocator(obj: object): void {
  if (getDeepObserverLocator(obj) != null) return;
  try {
    const locator = resolve(IObserverLocator);
    Object.defineProperty(obj, observerLocatorKey, {
      value: locator,
      enumerable: false,
      configurable: true,
    });
  } catch {
    // ignore if there is no active container
  }
}

export function resolveDeepObserverLocator(obj?: object): IObserverLocator {
  return getDeepObserverLocator(obj) ?? resolve(IObserverLocator);
}
