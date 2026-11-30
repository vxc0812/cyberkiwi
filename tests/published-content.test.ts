import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import {
  validatePublishedDirectory,
  validatePublishedRecord,
  validateSourceRegisterFile,
  type PublishedStory,
  type SourceRegister,
} from '../server/publishing/published';

let failures = 0;
async function check(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err: any) {
    failures++;
    console.log(`❌ [FAIL] ${name}: ${err?.message ?? err}`);
  }
}

const clientRoot = resolve(process.cwd());
const fixtureRoot = resolve(clientRoot, 'tests', 'fixtures');
const now = new Date('2026-11-30T12:30:00Z');
const fixtureRegisterPath = resolve(fixtureRoot, 'source-register-approved.json');
const fixturePublishedDir = resolve(fixtureRoot, 'published');

async function main(): Promise<void> {
  await check('the real publication input is empty while the source register has no approvals', () => {
    const records = validatePublishedDirectory({
      publishedDir: resolve(clientRoot, 'content', 'published'),
      sourceRegisterPath: resolve(clientRoot, 'docs', 'source-register.json'),
      now,
    });
    assert.deepEqual(records, []);
    assert.deepEqual(validateSourceRegisterFile(resolve(clientRoot, 'docs', 'source-register.json'), now).sources, []);
  });

  let register!: SourceRegister;
  let story!: PublishedStory;
  await check('a complete fixture record validates against an approved source', () => {
    register = validateSourceRegisterFile(fixtureRegisterPath, now);
    const records = validatePublishedDirectory({
      publishedDir: fixturePublishedDir,
      sourceRegisterPath: fixtureRegisterPath,
      now,
    });
    assert.equal(records.length, 1);
    story = records[0];
    assert.equal(story.slug, 'credential-reset-scam');
  });

  await check('unknown register references are rejected', () => {
    const copy = structuredClone(story) as Record<string, any>;
    copy.sources[0].registerId = 'missing-source';
    assert.throws(
      () => validatePublishedRecord(copy, { sourceRegister: register, fileName: 'credential-reset-scam.json', now }),
      /unknown registerId/,
    );
  });

  await check('sources without public-display permission are rejected', () => {
    const restricted = structuredClone(register);
    restricted.sources[0].approvedUses = ['collection', 'storage'];
    assert.throws(
      () => validatePublishedRecord(story, { sourceRegister: restricted, fileName: 'credential-reset-scam.json', now }),
      /not approved for public-display/,
    );
  });

  await check('expired permission is rejected when a record tries to use it', () => {
    const expired = structuredClone(register);
    expired.sources[0].expiresAt = '2026-01-01T00:00:00Z';
    assert.throws(
      () => validatePublishedRecord(story, { sourceRegister: expired, fileName: 'credential-reset-scam.json', now }),
      /expired permission/,
    );
  });

  await check('dangling citations, unstable URLs, and unapproved revisions are rejected', () => {
    const dangling = structuredClone(story) as Record<string, any>;
    dangling.nextStep.sourceIds = ['missing-citation'];
    assert.throws(
      () => validatePublishedRecord(dangling, { sourceRegister: register, fileName: 'credential-reset-scam.json', now }),
      /dangling citation/,
    );

    const unstableUrl = structuredClone(story) as Record<string, any>;
    unstableUrl.sources[0].url = 'http://security-office.example.org/alert#section';
    assert.throws(
      () => validatePublishedRecord(unstableUrl, { sourceRegister: register, fileName: 'credential-reset-scam.json', now }),
      /absolute HTTPS URL/,
    );

    const unapproved = structuredClone(story) as Record<string, any>;
    unapproved.approval.status = 'draft';
    assert.throws(
      () => validatePublishedRecord(unapproved, { sourceRegister: register, fileName: 'credential-reset-scam.json', now }),
      /approval.status must be approved/,
    );
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
