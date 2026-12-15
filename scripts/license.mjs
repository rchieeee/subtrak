#!/usr/bin/env node
/**
 * Makes Subtrak license keys on the seller's computer.
 * The admin page (`npm run admin`) does the same with buttons.
 *
 *   npm run license -- init                          once: create the signing secret
 *   npm run license -- make plus "Juan, ref 1234"    a one-month Plus key from today
 *   npm run license -- make pro "Juan" --months 3    a Pro key for three months
 *   npm run license -- renew SUBTRAK-... "Juan, ref 5678"
 *                                     the next month, starting after the old key ends
 *                                     (--plan pro moves up to Pro, starting today)
 *   npm run license -- check SUBTRAK-...             what a key grants and until when
 *   npm run license -- revoke 1A2B3C4D               turn a key off (refund, leaked)
 *
 * Every key lasts a whole number of months and works through its last day.
 *
 * The signing secret lives OUTSIDE the project (Documents/subtrak-license by
 * default, or SUBTRAK_LICENSE_DIR). Never commit it, never send it to anyone.
 * Back it up: without it you can't make keys that the app accepts.
 */
import {
  SALES_FILE,
  SECRET_FILE,
  UserError,
  describeKey,
  initSecret,
  issueKey,
  renewKey,
  revokeSerial,
} from './lib/keys.mjs';

const USAGE = [
  'Usage:',
  '  npm run license -- make plus|pro "buyer, GCash ref" [--months N] [--from YYYY-MM-DD]',
  '  npm run license -- renew SUBTRAK-... "buyer, GCash ref" [--plan plus|pro] [--months N]',
  '  npm run license -- check SUBTRAK-...',
  '  npm run license -- revoke SERIAL',
].join('\n');

/** Splits "--months 3" style flags from the words of the note. */
function parseArgs(list) {
  const flags = {};
  const words = [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].startsWith('--')) {
      flags[list[i].slice(2)] = list[i + 1];
      i += 1;
    } else {
      words.push(list[i]);
    }
  }
  return { flags, words };
}

function printKey(made) {
  console.log(`Serial ${made.serial}: ${made.plan}, works through ${made.validUntil}. Saved to ${SALES_FILE}`);
  console.log('');
  console.log(made.key);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const { flags, words } = parseArgs(args);
  const months = Number(flags.months || 1);

  if (command === 'init') {
    const result = await initSecret();
    if (result.created) {
      console.log(`Created the signing secret: ${SECRET_FILE}`);
      console.log(`Public key written to src/config/payments.ts: ${result.publicKey}`);
      console.log('Back up that folder. Never commit or share license-secret.json.');
    } else {
      console.log(`A signing secret already exists at ${SECRET_FILE}; kept it.`);
      console.log(`Public key in the app: ${result.publicKey}`);
    }
  } else if (command === 'make') {
    if (words[0] !== 'plus' && words[0] !== 'pro') throw new UserError(USAGE);
    printKey(issueKey({ plan: words[0], from: flags.from, months, note: words.slice(1).join(' ') }));
  } else if (command === 'renew') {
    printKey(renewKey({ oldKey: words[0], plan: flags.plan, months, note: words.slice(1).join(' ') }));
  } else if (command === 'check') {
    const result = await describeKey(args.join(''));
    if (!result.ok) console.log(`Not a working key: ${result.reason}`);
    else {
      const state = result.state === 'ended' ? 'ended' : 'works through';
      console.log(`Serial ${result.serial}: ${result.tier}, made ${result.issuedOn}, ${state} ${result.validUntil}`);
    }
  } else if (command === 'revoke') {
    const result = await revokeSerial(args[0]);
    console.log(
      result.already
        ? `${result.serial} is already revoked.`
        : `Revoked ${result.serial}. Ship the app (deploy) for it to take effect.`
    );
  } else {
    console.log(`npm run license -- init\n${USAGE}`);
  }
}

main().catch((error) => {
  console.error(error instanceof UserError ? error.message : error);
  process.exit(1);
});
