import { readFileSync } from 'node:fs';
import type { JournalStep } from './journal-replay.js';

// Run a verified older replay module in a short-lived process. Loading every
// historical rules bundle into the current writer would retain them indefinitely.
const { snapshot, steps } = JSON.parse(readFileSync(0, 'utf8')) as { snapshot: string; steps: JournalStep[] };
const archived = await import(process.argv[2]) as { replayJournal(snapshot: string, steps: JournalStep[]): string };
process.stdout.write(archived.replayJournal(snapshot, steps));
