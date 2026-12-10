import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';

// A supplied, disposable Linux network namespace is part of the test fixture.
// Refuse to replace any real network interface or the caller's host qdisc.
export function isolatedLoopback() {
  assert.equal(process.platform, 'linux');
  assert.equal(process.env.FORPOST_QA_NETNS, 'disposable-loopback');
  assert.notEqual(readlinkSync('/proc/self/ns/net'), readlinkSync('/proc/1/ns/net'));
  const list = (command, args) => JSON.parse(execFileSync(command, args, { encoding: 'utf8' }));
  assert.deepEqual(list('ip', ['-j', 'link', 'show']).map(link => link.ifname), ['lo']);
  const original = list('tc', ['-j', 'qdisc', 'show', 'dev', 'lo']);
  assert.ok(original.length === 0 || original.every(qdisc => qdisc.kind === 'noqueue'));
  let installed = false;
  return {
    set(rtt, jitter, loss) {
      const args = ['qdisc', 'replace', 'dev', 'lo', 'root', 'netem', 'limit', '10000'];
      if (rtt || jitter) args.push('delay', `${rtt / 2}ms`, `${jitter / 2}ms`);
      if (loss) args.push('loss', 'random', `${loss}%`);
      execFileSync('tc', args);
      installed = true;
    },
    counters() {
      const [qdisc] = list('tc', ['-s', '-j', 'qdisc', 'show', 'dev', 'lo']);
      assert.equal(qdisc.kind, 'netem');
      return { packets: qdisc.packets, drops: qdisc.drops, bytes: qdisc.bytes };
    },
    close() {
      if (installed) execFileSync('tc', ['qdisc', 'del', 'dev', 'lo', 'root']);
    },
  };
}

export function counterDelta(before, after) {
  return { packets: after.packets - before.packets, drops: after.drops - before.drops, bytes: after.bytes - before.bytes };
}
