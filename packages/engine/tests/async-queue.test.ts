import { describe, expect, it } from "vitest";

import { AsyncQueue } from "../src/async-queue.js";

describe("AsyncQueue", () => {
  it("entrega los valores en orden", async () => {
    const queue = new AsyncQueue<number>();
    queue.push(1);
    queue.push(2);
    queue.end();

    const values: number[] = [];
    for await (const value of queue) {
      values.push(value);
    }

    expect(values).toEqual([1, 2]);
  });

  it("resuelve un consumidor que espera", async () => {
    const queue = new AsyncQueue<string>();
    const iterator = queue[Symbol.asyncIterator]();
    const pending = iterator.next();

    queue.push("hola");
    queue.end();

    await expect(pending).resolves.toEqual({ value: "hola", done: false });
    await expect(iterator.next()).resolves.toMatchObject({ done: true });
  });

  it("propaga el error al consumidor", async () => {
    const queue = new AsyncQueue<number>();
    const iterator = queue[Symbol.asyncIterator]();
    const pending = iterator.next();

    queue.fail(new Error("boom"));

    await expect(pending).rejects.toThrow("boom");
  });

  it("ignora pushes después de terminar", async () => {
    const queue = new AsyncQueue<number>();
    queue.end();
    queue.push(1);

    const values: number[] = [];
    for await (const value of queue) {
      values.push(value);
    }

    expect(values).toEqual([]);
  });
});
