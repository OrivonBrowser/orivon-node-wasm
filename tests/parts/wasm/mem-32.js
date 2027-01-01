// Loads and stores of numbers and vectors in a memory of 32-bit addresses: mem.mjs says at which addresses.
import('./mem.mjs').then(({ askMemory, memOps }) => askMemory(memOps((n) => !/atomic/.test(n))));
