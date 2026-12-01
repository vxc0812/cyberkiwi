import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

export const PUBLISHED_SCHEMA_VERSION = 1 as const;
export const SOURCE_REGISTER_SCHEMA_VERSION = 1 as const;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SOURCE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const TOPICS = new Set(['phones-apps', 'accounts-passwords', 'scams-shopping', 'school-family', 'home-devices']);
const ACTION_STATUSES = new Set(['act-now', 'check-if-this-applies', 'no-action-needed-right-now']);
const UPDATE_KINDS = new Set(['publication', 'update', 'correction']);
const SOURCE_USES = new Set(['collection', 'storage', 'public-display', 'ai-processing', 'redistribution', 'breaking-alerts']);

export type ActionStatus = 'act-now' | 'check-if-this-applies' | 'no-action-needed-right-now';
export type UpdateKind = 'publication' | 'update' | 'correction';

export interface SourceRegisterEntry {
  id: string;
  publisher: string;
  officialUrl: string;
  status: 'approved' | 'blocked';
  approvedUses: string[];
  evidenceUrl: string;
  approvedAt: string;
  reviewAt: string;
  expiresAt: string | null;
}

export interface SourceRegister {
  schemaVersion: typeof SOURCE_REGISTER_SCHEMA_VERSION;
  sources: SourceRegisterEntry[];
}

export interface PublishedSource {
  id: string;
  registerId: string;
  publisher: string;
  title: string;
  url: string;
}

export interface PublishedAnswer {
  text: string;
  sourceIds: string[];
}

export interface PublishedUpdate {
  at: string;
  kind: UpdateKind;
  text: string;
  sourceIds: string[];
}

export interface PublishedStory {
  schemaVersion: typeof PUBLISHED_SCHEMA_VERSION;
  slug: string;
  revision: number;
  title: string;
  topics: string[];
  whatChanged: PublishedAnswer;
  whoIsAffected: PublishedAnswer;
  nextStep: PublishedAnswer;
  actionStatus: ActionStatus;
  uncertainty?: string;
  sources: PublishedSource[];
  verifiedAt: string;
  publishedAt: string;
  updates: PublishedUpdate[];
  approval: { status: 'approved'; approvedAt: string };
}

export interface PublishedValidationOptions {
  sourceRegister: SourceRegister;
  fileName?: string;
  now?: Date;
}

export interface PublishedDirectoryOptions {
  publishedDir: string;
  sourceRegisterPath: string;
  now?: Date;
}

export class PublishedContentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublishedContentValidationError';
  }
}

function fail(message: string): never {
  throw new PublishedContentValidationError(message);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(`${path} must be an object`);
  return value as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, allowed: string[], required: string[], path: string): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) fail(`${path}.${key} is not allowed`);
  }
  for (const key of required) {
    if (!(key in value)) fail(`${path}.${key} is required`);
  }
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(`${path} must be a string`);
  return value;
}

function nonEmpty(value: unknown, path: string): string {
  const result = string(value, path);
  if (result.trim().length === 0) fail(`${path} must not be empty`);
  return result;
}

function array(value: unknown, path = 'value'): unknown[] {
  if (!Array.isArray(value)) fail(`${path} must be an array`);
  return value;
}

function unique(values: string[], path: string): void {
  if (new Set(values).size !== values.length) fail(`${path} must not contain duplicates`);
}

function timestamp(value: unknown, path: string): string {
  const result = string(value, path);
  if (!ISO_UTC.test(result) || Number.isNaN(Date.parse(result))) fail(`${path} must be an ISO 8601 UTC timestamp`);
  return result;
}

function stableUrl(value: unknown, path: string): string {
  const result = string(value, path);
  let parsed: URL;
  try {
    parsed = new URL(result);
  } catch {
    fail(`${path} must be an absolute HTTPS URL`);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password || parsed.hash) {
    fail(`${path} must be an absolute HTTPS URL without credentials or a fragment`);
  }
  return result;
}

function stringList(value: unknown, path: string): string[] {
  const values = array(value, path).map((item, index) => nonEmpty(item, `${path}[${index}]`));
  unique(values, path);
  return values;
}

function validateSourceRegister(value: unknown, now: Date): SourceRegister {
  const root = object(value, 'source register');
  exactKeys(root, ['schemaVersion', 'sources'], ['schemaVersion', 'sources'], 'source register');
  if (root.schemaVersion !== SOURCE_REGISTER_SCHEMA_VERSION) fail('source register.schemaVersion must be 1');

  const sources = array(root.sources).map((item, index) => {
    const path = `source register.sources[${index}]`;
    const source = object(item, path);
    exactKeys(
      source,
      ['id', 'publisher', 'officialUrl', 'status', 'approvedUses', 'evidenceUrl', 'approvedAt', 'reviewAt', 'expiresAt'],
      ['id', 'publisher', 'officialUrl', 'status', 'approvedUses', 'evidenceUrl', 'approvedAt', 'reviewAt', 'expiresAt'],
      path,
    );
    const id = nonEmpty(source.id, `${path}.id`);
    if (!SOURCE_ID.test(id)) fail(`${path}.id must be a lowercase hyphenated identifier`);
    const status = nonEmpty(source.status, `${path}.status`);
    if (status !== 'approved' && status !== 'blocked') fail(`${path}.status must be approved or blocked`);
    const approvedUses = stringList(source.approvedUses, `${path}.approvedUses`);
    for (const use of approvedUses) {
      if (!SOURCE_USES.has(use)) fail(`${path}.approvedUses contains an unknown use: ${use}`);
    }
    const expiresAt = source.expiresAt === null ? null : timestamp(source.expiresAt, `${path}.expiresAt`);
    return {
      id,
      publisher: nonEmpty(source.publisher, `${path}.publisher`),
      officialUrl: stableUrl(source.officialUrl, `${path}.officialUrl`),
      status: status as SourceRegisterEntry['status'],
      approvedUses,
      evidenceUrl: stableUrl(source.evidenceUrl, `${path}.evidenceUrl`),
      approvedAt: timestamp(source.approvedAt, `${path}.approvedAt`),
      reviewAt: timestamp(source.reviewAt, `${path}.reviewAt`),
      expiresAt,
    } satisfies SourceRegisterEntry;
  });
  unique(sources.map((source) => source.id), 'source register.sources ids');
  return { schemaVersion: SOURCE_REGISTER_SCHEMA_VERSION, sources };
}

function validateAnswer(value: unknown, path: string): PublishedAnswer {
  const answer = object(value, path);
  exactKeys(answer, ['text', 'sourceIds'], ['text', 'sourceIds'], path);
  const sourceIds = stringList(answer.sourceIds, `${path}.sourceIds`);
  if (sourceIds.length === 0) fail(`${path}.sourceIds must not be empty`);
  return { text: nonEmpty(answer.text, `${path}.text`), sourceIds };
}

function validateUpdate(value: unknown, path: string): PublishedUpdate {
  const update = object(value, path);
  exactKeys(update, ['at', 'kind', 'text', 'sourceIds'], ['at', 'kind', 'text', 'sourceIds'], path);
  const kind = nonEmpty(update.kind, `${path}.kind`);
  if (!UPDATE_KINDS.has(kind)) fail(`${path}.kind is invalid`);
  const sourceIds = stringList(update.sourceIds, `${path}.sourceIds`);
  if (sourceIds.length === 0) fail(`${path}.sourceIds must not be empty`);
  return {
    at: timestamp(update.at, `${path}.at`),
    kind: kind as UpdateKind,
    text: nonEmpty(update.text, `${path}.text`),
    sourceIds,
  };
}

export function validateSourceRegisterFile(filePath: string, now: Date = new Date()): SourceRegister {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (error) {
    fail(`Could not read source register ${filePath}: ${(error as Error).message}`);
  }
  return validateSourceRegister(parsed, now);
}

export function validatePublishedRecord(value: unknown, options: PublishedValidationOptions): PublishedStory {
  const root = object(value, options.fileName ?? 'record');
  const path = options.fileName ?? 'record';
  exactKeys(
    root,
    ['schemaVersion', 'slug', 'revision', 'title', 'topics', 'whatChanged', 'whoIsAffected', 'nextStep', 'actionStatus', 'uncertainty', 'sources', 'verifiedAt', 'publishedAt', 'updates', 'approval'],
    ['schemaVersion', 'slug', 'revision', 'title', 'topics', 'whatChanged', 'whoIsAffected', 'nextStep', 'actionStatus', 'sources', 'verifiedAt', 'publishedAt', 'updates', 'approval'],
    path,
  );
  if (root.schemaVersion !== PUBLISHED_SCHEMA_VERSION) fail(`${path}.schemaVersion must be 1`);

  const slug = nonEmpty(root.slug, `${path}.slug`);
  if (!SLUG.test(slug)) fail(`${path}.slug must be lowercase hyphenated`);
  if (options.fileName && basename(options.fileName) !== `${slug}.json`) {
    fail(`${path} file name must be ${slug}.json`);
  }
  if (typeof root.revision !== 'number' || !Number.isInteger(root.revision) || root.revision < 1) {
    fail(`${path}.revision must be a positive integer`);
  }

  const topics = stringList(root.topics, `${path}.topics`);
  if (topics.length === 0) fail(`${path}.topics must not be empty`);
  for (const topic of topics) if (!TOPICS.has(topic)) fail(`${path}.topics contains an unknown topic: ${topic}`);

  const sourceValues = array(root.sources);
  if (sourceValues.length === 0) fail(`${path}.sources must not be empty`);
  const sources = sourceValues.map((item, index) => {
    const sourcePath = `${path}.sources[${index}]`;
    const source = object(item, sourcePath);
    exactKeys(source, ['id', 'registerId', 'publisher', 'title', 'url'], ['id', 'registerId', 'publisher', 'title', 'url'], sourcePath);
    const id = nonEmpty(source.id, `${sourcePath}.id`);
    if (!SOURCE_ID.test(id)) fail(`${sourcePath}.id must be a lowercase hyphenated identifier`);
    return {
      id,
      registerId: nonEmpty(source.registerId, `${sourcePath}.registerId`),
      publisher: nonEmpty(source.publisher, `${sourcePath}.publisher`),
      title: nonEmpty(source.title, `${sourcePath}.title`),
      url: stableUrl(source.url, `${sourcePath}.url`),
    } satisfies PublishedSource;
  });
  unique(sources.map((source) => source.id), `${path}.sources ids`);

  const registerById = new Map(options.sourceRegister.sources.map((source) => [source.id, source]));
  for (const source of sources) {
    const registered = registerById.get(source.registerId);
    if (!registered) fail(`${path}.sources.${source.id} references an unknown registerId: ${source.registerId}`);
    if (registered.status !== 'approved') fail(`${path}.sources.${source.id} references a source that is not approved`);
    if (!registered.approvedUses.includes('public-display')) {
      fail(`${path}.sources.${source.id} is not approved for public-display`);
    }
    if (registered.expiresAt && Date.parse(registered.expiresAt) <= (options.now ?? new Date()).getTime()) {
      fail(`${path}.sources.${source.id} references expired permission`);
    }
    if (registered.publisher !== source.publisher) {
      fail(`${path}.sources.${source.id}.publisher does not match the source register`);
    }
  }

  const verifiedAt = timestamp(root.verifiedAt, `${path}.verifiedAt`);
  const publishedAt = timestamp(root.publishedAt, `${path}.publishedAt`);
  if (Date.parse(publishedAt) > Date.parse(verifiedAt)) fail(`${path}.publishedAt cannot be after verifiedAt`);

  const updatesValue = array(root.updates, `${path}.updates`);
  if (updatesValue.length === 0) fail(`${path}.updates must not be empty`);
  const updates = updatesValue.map((item, index) => validateUpdate(item, `${path}.updates[${index}]`));
  for (let index = 1; index < updates.length; index++) {
    if (Date.parse(updates[index - 1].at) > Date.parse(updates[index].at)) fail(`${path}.updates must be chronological`);
  }

  const answers = {
    whatChanged: validateAnswer(root.whatChanged, `${path}.whatChanged`),
    whoIsAffected: validateAnswer(root.whoIsAffected, `${path}.whoIsAffected`),
    nextStep: validateAnswer(root.nextStep, `${path}.nextStep`),
  };
  const actionStatus = nonEmpty(root.actionStatus, `${path}.actionStatus`);
  if (!ACTION_STATUSES.has(actionStatus)) fail(`${path}.actionStatus is invalid`);

  const approval = object(root.approval, `${path}.approval`);
  exactKeys(approval, ['status', 'approvedAt'], ['status', 'approvedAt'], `${path}.approval`);
  if (approval.status !== 'approved') fail(`${path}.approval.status must be approved`);
  const approvedAt = timestamp(approval.approvedAt, `${path}.approval.approvedAt`);

  const citedIds = new Set<string>();
  for (const answer of Object.values(answers)) {
    for (const sourceId of answer.sourceIds) {
      if (!sources.some((source) => source.id === sourceId)) fail(`${path} has a dangling citation: ${sourceId}`);
      citedIds.add(sourceId);
    }
  }
  for (const update of updates) {
    for (const sourceId of update.sourceIds) {
      if (!sources.some((source) => source.id === sourceId)) fail(`${path} has a dangling citation: ${sourceId}`);
      citedIds.add(sourceId);
    }
  }
  for (const source of sources) if (!citedIds.has(source.id)) fail(`${path}.sources.${source.id} is never cited`);

  const uncertainty = root.uncertainty === undefined ? undefined : nonEmpty(root.uncertainty, `${path}.uncertainty`);
  return {
    schemaVersion: PUBLISHED_SCHEMA_VERSION,
    slug,
    revision: root.revision as number,
    title: nonEmpty(root.title, `${path}.title`),
    topics,
    ...answers,
    actionStatus: actionStatus as ActionStatus,
    ...(uncertainty === undefined ? {} : { uncertainty }),
    sources,
    verifiedAt,
    publishedAt,
    updates,
    approval: { status: 'approved', approvedAt },
  };
}

function parseJsonFile(filePath: string): unknown {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (error) {
    fail(`Could not read JSON ${filePath}: ${(error as Error).message}`);
  }
}

export function validatePublishedDirectory(options: PublishedDirectoryOptions): PublishedStory[] {
  const now = options.now ?? new Date();
  const sourceRegister = validateSourceRegisterFile(options.sourceRegisterPath, now);
  const files = readdirSync(options.publishedDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();
  const records = files.map((fileName) => {
    const filePath = join(options.publishedDir, fileName);
    return validatePublishedRecord(parseJsonFile(filePath), { sourceRegister, fileName, now });
  });
  unique(records.map((record) => record.slug), 'published record slugs');
  return records.sort((a, b) => a.slug.localeCompare(b.slug));
}
