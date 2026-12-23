// Кілька потоків (worker_threads) для важких обчислень: та сама функція модуля — над різними шматками списку.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

if (!isMainThread) {
  parentPort.on('message', async ({ module, fn, args }) => {
    try {
      parentPort.postMessage({ result: await (await import(module))[fn](...args) });
    } catch (error) {
      parentPort.postMessage({ error: error.stack ?? String(error) });
    }
  });
}

const ask = (worker, message) =>
  new Promise((resolve, reject) => {
    worker.once('error', reject);
    worker.once('message', ({ error, result }) => {
      worker.off('error', reject);
      if (error) reject(new Error(error));
      else resolve(result);
    });
    worker.postMessage(message);
  });

/** Пул потоків; кілька ядер лишаємо вільними — комп'ютером користуються. Стан модуля в кожному потоці живе між викликами. */
export function openPool(size = Math.max(1, availableParallelism() - 3)) {
  const workers = Array.from({ length: size }, () => new Worker(new URL(import.meta.url)));
  /** Викликати функцію в кожному потоці → масив результатів. */
  const each = (module, fn, argsOf) => Promise.all(workers.map((worker, w) => ask(worker, { module, fn, args: argsOf(w) })));
  return {
    each,
    /** `fn(шматок списку, …shared)` повертає масив тієї ж довжини; разом — у порядку списку. */
    async map(module, fn, items, ...shared) {
      const parts = await each(module, fn, (w) => [items.filter((_, i) => i % size === w), ...shared]);
      return items.map((_, i) => parts[i % size][Math.floor(i / size)]);
    },
    close: () => Promise.all(workers.map((worker) => worker.terminate())),
  };
}
