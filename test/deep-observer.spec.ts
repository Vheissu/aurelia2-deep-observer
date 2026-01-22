import { DI, Registration } from '@aurelia/kernel';
import { IPlatform } from '@aurelia/kernel';
import { Platform } from '@aurelia/platform';
import { DirtyChecker, IObserverLocator, runTasks } from '@aurelia/runtime';

import {
  deepObservable,
  setDeepObserverLocator,
  watchDeep,
} from '../src';

function createObserverLocator() {
  const container = DI.createContainer();
  Registration.instance(IPlatform, Platform.getOrCreate(globalThis)).register(container);
  DirtyChecker.register(container);
  const locator = container.get(IObserverLocator);
  setDeepObserverLocator(locator);
  return locator;
}

describe('deep observer', () => {
  beforeEach(() => {
    createObserverLocator();
  });

  it('observes nested property changes via @deepObservable', () => {
    let calls = 0;
    let lastOld: unknown;
    let lastNew: unknown;

    class Model {
      @deepObservable
      public state = { nested: { value: 1 } };

      public stateChanged(newValue: unknown, oldValue: unknown) {
        calls++;
        lastNew = newValue;
        lastOld = oldValue;
      }
    }

    const model = new Model();
    // accessing ensures observer is created and subscribed
    void model.state;

    model.state.nested.value = 2;

    expect(calls).toBe(1);
    expect(lastNew).toBe(model.state);
    expect(lastOld).toBe(model.state);
  });

  it('respects maxDepth by ignoring deeper changes', () => {
    let calls = 0;

    class Model {
      @deepObservable({ maxDepth: 1 })
      public state = { child: { value: 1 } };

      public stateChanged() {
        calls++;
      }
    }

    const model = new Model();
    void model.state;

    model.state.child.value = 2;
    expect(calls).toBe(0);

    model.state.child = { value: 3 };
    expect(calls).toBe(1);
  });

  it('can disable array index observation while keeping collection changes', () => {
    let calls = 0;

    class Model {
      @deepObservable({ observeArrayIndices: false })
      public items = [1, 2, 3];

      public itemsChanged() {
        calls++;
      }
    }

    const model = new Model();
    void model.items;

    model.items[0] = 10;
    expect(calls).toBe(0);

    model.items.push(4);
    expect(calls).toBe(1);
  });

  it('watchDeep triggers immediately and on deep changes', () => {
    const model = { state: { nested: { value: 1 } } };
    let calls = 0;

    watchDeep(model, obj => obj.state, () => {
      calls++;
    });

    expect(calls).toBe(1);

    model.state.nested.value = 2;
    expect(calls).toBe(2);
  });

  it('watchDeep respects async flush', () => {
    const model = { state: { nested: { value: 1 } } };
    let calls = 0;

    watchDeep(model, obj => obj.state, () => {
      calls++;
    }, { flush: 'async' });

    expect(calls).toBe(1);

    model.state.nested.value = 2;
    expect(calls).toBe(1);

    runTasks();
    expect(calls).toBe(2);
  });
});
