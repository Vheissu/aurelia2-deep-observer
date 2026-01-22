import { type Constructable } from '@aurelia/kernel';
import {
  ConnectableSwitcher,
  getObserverLookup,
  type IObservable,
  type ObservableGetter,
} from '@aurelia/runtime';
import { createDeepObserver, shouldStartDeepObservation } from './deep-observer';
import { captureObserverLocator, resolveDeepObserverLocator, setDeepObserverLocator } from './observer-locator';
import type { DeepObservableDefinition } from './types';

const noValue = Symbol('no-value');

type FieldInitializer<TFThis extends object, TValue> = (this: TFThis, initialValue: TValue) => TValue;
type DeepObservableFieldDecorator<TFThis extends object, TValue> = (target: undefined, context: ClassFieldDecoratorContext<TFThis, TValue>) => FieldInitializer<TFThis, TValue>;
type DeepObservableClassDecorator<TCThis extends Constructable> = (target: TCThis, context: ClassDecoratorContext<TCThis>) => void;

export function deepObservable<TFThis extends object, TValue>(target: undefined, context: ClassFieldDecoratorContext<TFThis, TValue>): FieldInitializer<TFThis, TValue>;
export function deepObservable<TCThis extends Constructable, TFThis extends object, TValue>(config: DeepObservableDefinition): (target: TCThis | undefined, context: ClassDecoratorContext<TCThis> | ClassFieldDecoratorContext<TFThis, TValue>) => FieldInitializer<TFThis, TValue> | void;
export function deepObservable<TCThis extends Constructable>(key: PropertyKey): DeepObservableClassDecorator<TCThis>;
export function deepObservable<TFThis extends object, TValue>(): DeepObservableFieldDecorator<TFThis, TValue>;
export function deepObservable<TCThis extends Constructable, TFThis extends object, TValue>(
  targetOrConfig?: undefined | DeepObservableDefinition | PropertyKey,
  context?: ClassFieldDecoratorContext
): DeepObservableClassDecorator<TCThis> | DeepObservableFieldDecorator<TFThis, TValue> | FieldInitializer<TFThis, TValue> | void {
  let isClassDecorator = false;
  let config: DeepObservableDefinition;
  if (typeof targetOrConfig === 'object') {
    config = targetOrConfig;
  } else if (targetOrConfig != null) {
    config = { name: targetOrConfig };
    isClassDecorator = true;
  } else {
    config = {};
  }

  if (arguments.length === 0) {
    return function (target: unknown, ctx: DecoratorContext) {
      if (ctx.kind !== 'field') throw new Error('Invalid deepObservable usage.');
      return createFieldInitializer(ctx as ClassFieldDecoratorContext<TFThis, TValue>, config);
    };
  }

  if (context?.kind === 'field') return createFieldInitializer(context, config);

  if (isClassDecorator) {
    return function (target: TCThis, ctx: ClassDecoratorContext<TCThis>) {
      createDescriptor(target, config.name!, () => noValue, true, config);
    };
  }

  return function (target: TCThis | undefined, ctx: ClassDecoratorContext<TCThis> | ClassFieldDecoratorContext<TFThis, TValue>) {
    switch (ctx.kind) {
      case 'field':
        return createFieldInitializer(ctx, config);
      case 'class':
        return createDescriptor(target as TCThis, config.name!, () => noValue, true, config);
      default:
        throw new Error('Invalid deepObservable usage.');
    }
  };
}

function createFieldInitializer<TFThis extends object, TValue>(context: ClassFieldDecoratorContext<TFThis, TValue>, config: DeepObservableDefinition) {
  let initialValue: TValue;
  context.addInitializer(function (this: TFThis) {
    captureObserverLocator(this);
    createDescriptor(this, context.name, () => initialValue, false, config);
  });
  return function (this: TFThis, value: TValue) {
    return (initialValue = value);
  };
}

function createDescriptor(
  target: object | Function,
  property: PropertyKey,
  initialValue: () => unknown,
  targetIsClass: boolean,
  config: DeepObservableDefinition,
): void {
  const callbackKey = config.callback ?? (typeof property === 'symbol' ? property : `${String(property)}Changed`);
  const setter = config.set;

  const observableGetter: ObservableGetter = function (this: IObservable) {
    const observer = getDeepObserver(this, property, callbackKey, initialValue, config, setter);
    ConnectableSwitcher.current?.subscribeTo(observer);
    return observer.getValue();
  };
  observableGetter.getObserver = function (obj: IObservable) {
    return getDeepObserver(obj, property, callbackKey, initialValue, config, setter);
  };

  const descriptor = {
    enumerable: true,
    configurable: true,
    get: observableGetter,
    set(this: IObservable, newValue: unknown) {
      getDeepObserver(this, property, callbackKey, initialValue, config, setter).setValue(newValue);
    },
  };

  if (targetIsClass) {
    Object.defineProperty((target as Function).prototype, property, descriptor);
  } else {
    Object.defineProperty(target, property, descriptor);
  }
}

function getDeepObserver(
  obj: IObservable,
  key: PropertyKey,
  callbackKey: PropertyKey,
  initialValue: () => unknown,
  config: DeepObservableDefinition,
  setter?: DeepObservableDefinition['set'],
) {
  const lookup = getObserverLookup(obj);
  let observer = lookup[key as PropertyKey] as ReturnType<typeof createDeepObserver> | undefined;
  if (observer == null) {
    const oL = resolveDeepObserverLocator(obj);
    const value = initialValue();
    const hasInitialValue = value !== noValue;
    let storedValue = hasInitialValue ? value : undefined;
    const hooks = {
      readValue: () => storedValue,
      writeValue: (v: unknown) => {
        storedValue = v;
      },
    };

    observer = createDeepObserver(oL, hooks, config, storedValue, hasInitialValue, setter);
    lookup[key as PropertyKey] = observer;

    const callback = (obj as Record<PropertyKey, unknown>)[callbackKey];
    if (shouldStartDeepObservation(callback)) {
      observer.setPropertyCallback(callback as (newValue: unknown, oldValue: unknown) => void, obj);
    }
  }
  return observer;
}
