import { childGuard } from './child/devices.js';
import { quranLockRoutes } from './quranLock/routes.js';
import { childDeviceRoutes, childParentRoutes } from './child/routes.js';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { isIP } from 'node:net';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.js';
import { contentRoutes, type ContentRouteDeps } from './content/routes.js';
import { accountRoutes, consentConfirmRoute, type AccountRouteDeps } from './account/routes.js';
import type { TokenVerifier } from './auth/verifier.js';
import { pgErrorStatus } from './db/db.js';
import { requireAuth } from './http.js';
import { progressRoutes } from './progress/routes.js';
import { createQuranMeta, type QuranMeta } from './progress/quranMeta.js';
import { loadCatalog, type LessonCatalog } from './lessons/catalog.js';
import { loadReflections, type Reflections } from './reflections/reflections.js';
import { publicReflectionRoutes } from './reflections/routes.js';
import { adhkarAudioBaseUrl, adhkarAudioManifest } from './adhkar/audio.js';
import { publicAdhkarRoutes } from './adhkar/routes.js';
import { rootsRoutes, rootsUnavailableRoutes } from './roots/routes.js';
import type { Db } from './db/db.js';
import { lessonProgressRoutes, publicLessonRoutes } from './lessons/routes.js';
import { searchRoutes, type SearchRouteDeps } from './search/routes.js';
import { loadGrammarBank, type GrammarBank, type GrammarItem } from './grammar/bank.js';
import { createCorpusItemSource } from './grammar/corpusItems.js';
import { createGrammarCatalog, grammarPublicRoutes } from './grammar/routes.js';
import { loadQuranLessons } from './quranLessons/curriculum.js';
import { quranLessonsLearnerRoutes, quranLessonsPublicRoutes } from './quranLessons/routes.js';
import { teacherLearnerRoutes, teacherPublicRoutes } from './teacher/routes.js';
import { createGeminiTutorAdapter, type TutorModelAdapter } from './tutor/provider.js';
import { tutorRoutes } from './tutor/routes.js';
import { batchRoutes, internalKey } from './batch/routes.js';
import { proxyTrust } from './proxyTrust.js';

export interface AppDeps {
  config: Config;
  /** Quran Foundation content proxy. null = credentials not configured. */
  content?: ContentRouteDeps | null;
  /** Quran Foundation exact search proxy. null = credentials not configured. */
  search?: SearchRouteDeps | null;
  /** User data API. null = database/auth not configured. */
  userData?: (AccountRouteDeps & { verifyToken: TokenVerifier }) | null;
  /** Quran structure for daily portions; defaults to one backed by `content`. */
  meta?: QuranMeta | null;
  /** Qaida lesson catalog; defaults to server/content/qaida.json. */
  catalog?: LessonCatalog;
  /** Curated reflection-of-the-day list; defaults to server/content/reflections.json. */
  reflections?: Reflections;
  /** Word roots (imported from the Quranic Arabic Corpus). null = no database. */
  roots?: { db: Db } | null;
  /** Hand-authored Grammar Practice bank; defaults to server/content/grammar/. */
  grammarBank?: GrammarBank;
  /** Source of corpus-generated Grammar Items; defaults to one backed by the roots/user database. */
  grammarCorpus?: { get(): Promise<GrammarItem[]> };
  /** Optional LLM adapter for adult-only /v1/tutor/* (defaults to GEMINI_API_KEY when set). */
  tutorAdapter?: TutorModelAdapter | null;
  /**
   * Register the Teacher Engine labs and the Ustādh tutor (ADR 0009). When unset, they are on
   * only if TEACHER_LABS=1; leave that unset in production until their content is scholar-reviewed.
   */
  teacherLabs?: boolean;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const internal = internalKey();
  const app = Fastify({
    // Named proxies only, never `true`: `true` takes the left-most X-Forwarded-For entry,
    // which the caller writes, so anyone could give themselves a fresh rate-limit bucket.
    // (Fastify types the trust function's address as a string; a Unix socket has none.)
    trustProxy: proxyTrust(config.TRUST_PROXY) as false | ((addr: string, hop: number) => boolean),
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            // Never log request bodies, auth headers or query strings that could carry tokens
            // (the consent link's token is in its query string).
            serializers: {
              req: (req: { method: string; url: string }) => ({
                method: req.method,
                url: req.url.split('?')[0],
              }),
            },
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.headers["x-jariya-internal"]',
            ],
          },
  });

  await app.register(sensible);
  // CORS: only exact-match origins from CORS_ORIGINS get a grant. Native clients send no Origin
  // and need none. Vary on every response so a shared cache never serves one origin's grant to
  // another. No credentials (the API uses bearer tokens, not cookies) and no '*' except on
  // publicly cacheable responses (onSend hook below).
  const allowedOrigins = new Set(config.CORS_ORIGINS);
  app.addHook('onRequest', async (req, reply) => {
    void reply.header('vary', 'Origin');
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      void reply.header('access-control-allow-origin', origin);
      void reply.header('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE');
      void reply.header('access-control-allow-headers', 'Authorization, Content-Type, Accept');
      void reply.header('access-control-max-age', '7200');
    }
    // Preflights are answered here, before the rate limiter is registered.
    if (req.method === 'OPTIONS') {
      return reply.status(204).send();
    }
  });
  // Exception to "never '*'": Hostinger's CDN caches `public` responses and ignores Vary:
  // Origin, so the copy a native client (no Origin) primed would reach the browser without a
  // grant. A response a shared cache may keep is public data, so any site may read it.
  app.addHook('onSend', async (_req, reply, payload) => {
    // An error is never cached. Some routes set `public` before their handler runs, so a 4xx
    // or 5xx (a bad id, a brief upstream failure) would otherwise be served by the CDN to
    // everyone for up to a day.
    if (reply.statusCode >= 400) void reply.header('cache-control', 'no-store');
    const cacheControl = reply.getHeader('cache-control');
    if (typeof cacheControl === 'string' && /^\s*public\b/.test(cacheControl)) {
      void reply.header('access-control-allow-origin', '*');
    }
    return payload;
  });
  // Public reads (Quran content, search and roots) have their own, larger bucket: one screen can
  // make several requests, and they must not lock the user out of saving progress.
  const isCachedRead = (req: { method: string; url: string }) =>
    req.method === 'GET' &&
    (req.url.startsWith('/v1/content/') ||
      req.url.startsWith('/v1/search') ||
      req.url.startsWith('/v1/roots/'));
  if (config.NODE_ENV !== 'test') logProxyShape(app);
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_PER_MINUTE,
    timeWindow: '1 minute',
    // req.ip is undefined on a Unix-socket connection with no trusted proxy header.
    keyGenerator: (req) => req.ip ?? 'unknown',
    // A batch is counted once; the reads it makes for the caller are not counted again.
    allowList: (req) => isCachedRead(req) || internal.isInternal(req),
  });
  const cachedReadLimit = { max: config.RATE_LIMIT_PER_MINUTE * 5, timeWindow: '1 minute' };

  const codeForStatus: Record<number, string> = {
    400: 'bad_request',
    401: 'unauthorized',
    403: 'forbidden',
    404: 'not_found',
    409: 'conflict',
    413: 'payload_too_large',
    415: 'unsupported_media_type',
    429: 'too_many_requests',
  };
  app.setErrorHandler(
    (err: { statusCode?: number; message: string; errorCode?: string }, req, reply) => {
      const pgErr = pgErrorStatus(err);
      if (pgErr) {
        return reply.status(pgErr.status).send({
          error: {
            code: pgErr.code,
            message: pgErr.status === 403 ? 'Not allowed' : 'Invalid data',
          },
        });
      }
      const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
      if (status >= 500) req.log.error({ err }, 'request failed');
      return reply.status(status).send({
        error: {
          code:
            err.errorCode ??
            codeForStatus[status] ??
            (status >= 500 ? 'internal_error' : 'bad_request'),
          message: status >= 500 ? 'Something went wrong' : err.message,
        },
      });
    },
  );

  app.get('/health', async () => ({ status: 'ok' }));

  const content = deps.content;
  await app.register(
    async (scope) => {
      await scope.register(rateLimit, cachedReadLimit);
      if (content) {
        await contentRoutes(scope, content);
      } else {
        scope.all('/*', async (_req, reply) =>
          reply.status(503).send({
            error: { code: 'content_not_configured', message: 'Quran content is not configured' },
          }),
        );
      }
    },
    { prefix: '/v1/content' },
  );

  await app.register(
    async (scope) => {
      await scope.register(rateLimit, cachedReadLimit);
      await searchRoutes(scope, deps.search);
    },
    { prefix: '/v1/search' },
  );

  const roots = deps.roots;
  await app.register(
    async (scope) => {
      await scope.register(rateLimit, cachedReadLimit);
      if (roots) await rootsRoutes(scope, roots);
      else await rootsUnavailableRoutes(scope);
    },
    { prefix: '/v1/roots' },
  );

  const catalog = deps.catalog ?? loadCatalog();
  await app.register(async (scope) => publicLessonRoutes(scope, catalog), { prefix: '/v1' });

  const corpusDb = deps.userData?.db ?? deps.roots?.db;
  const teacherLabs = deps.teacherLabs ?? process.env.TEACHER_LABS === '1';
  // Corpus-generated grammar items retype Quran words and grade QAC case, so they stay a lab.
  const grammar = createGrammarCatalog(
    deps.grammarBank ?? loadGrammarBank(),
    deps.grammarCorpus ??
      (corpusDb && teacherLabs
        ? createCorpusItemSource(corpusDb, app.log)
        : { get: async () => [] }),
  );
  await app.register(async (scope) => grammarPublicRoutes(scope, grammar), {
    prefix: '/v1',
  });
  const quranLessons = loadQuranLessons();
  await app.register(async (scope) => quranLessonsPublicRoutes(scope, quranLessons), {
    prefix: '/v1',
  });
  await app.register(
    async (scope) => teacherPublicRoutes(scope, { db: corpusDb ?? null, labs: teacherLabs }),
    { prefix: '/v1' },
  );

  const reflections = deps.reflections ?? loadReflections();
  await app.register(async (scope) => publicReflectionRoutes(scope, reflections), {
    prefix: '/v1',
  });
  const adhkarAudio = adhkarAudioManifest(adhkarAudioBaseUrl(config));
  await app.register(async (scope) => publicAdhkarRoutes(scope, adhkarAudio), {
    prefix: '/v1',
  });

  const userData = deps.userData;
  if (userData) {
    await app.register(async (scope) => consentConfirmRoute(scope, userData), { prefix: '/v1' });
    await app.register(
      async (scope) =>
        childDeviceRoutes(scope, {
          db: userData.db,
          authAdmin: userData.authAdmin,
          now: userData.now,
          signedIn: false,
          clientAddressKnown: config.TRUST_PROXY.length > 0,
        }),
      { prefix: '/v1' },
    );
    await app.register(
      async (scope) => {
        // Per-user data: never stored by the browser or any shared cache.
        scope.addHook('onRequest', async (_req, reply) => {
          void reply.header('cache-control', 'no-store');
        });
        requireAuth(scope, userData.verifyToken);
        scope.decorateRequest('child', null);
        scope.addHook('preHandler', childGuard(userData.db, userData.now ?? (() => new Date())));
        await childParentRoutes(scope, userData);
        await childDeviceRoutes(scope, { ...userData, signedIn: true });
        await accountRoutes(scope, userData);
        await quranLockRoutes(scope, userData);
        await progressRoutes(scope, {
          ...userData,
          meta: deps.meta ?? (content ? createQuranMeta(content) : null),
          grammar,
        });
        await lessonProgressRoutes(scope, { db: userData.db, catalog });
        await quranLessonsLearnerRoutes(scope, {
          db: userData.db,
          curriculum: quranLessons,
          grammar,
        });
        await teacherLearnerRoutes(scope, {
          db: userData.db,
          now: userData.now,
          labs: teacherLabs,
        });
        // The Ustādh is deferred (ADR 0009): its routes exist only with the labs.
        if (teacherLabs) {
          const geminiKey = process.env.GEMINI_API_KEY;
          const tutorAdapter =
            deps.tutorAdapter !== undefined
              ? deps.tutorAdapter
              : geminiKey
                ? createGeminiTutorAdapter({ apiKey: geminiKey })
                : null;
          await tutorRoutes(scope, {
            db: userData.db,
            adapter: tutorAdapter,
            now: userData.now,
          });
        }
        await batchRoutes(scope, internal);
      },
      { prefix: '/v1' },
    );
  } else {
    for (const path of ['/v1/me', '/v1/me/*', '/v1/learners', '/v1/learners/*', '/v1/consent/*']) {
      app.all(path, async (_req, reply) =>
        reply
          .status(503)
          .header('cache-control', 'no-store')
          .send({
            error: { code: 'accounts_not_configured', message: 'Accounts are not configured' },
          }),
      );
    }
  }

  return app;
}

/** `loopback`, `private`, `public` or `none`: the kind of an address, never the address. */
export function addressKind(addr: string | undefined): string {
  if (!addr) return 'none';
  const a = addr
    .trim()
    .replace(/^::ffff:/i, '')
    .toLowerCase();
  if (a === '::1' || a.startsWith('127.')) return 'loopback';
  if (
    /^10\./.test(a) ||
    /^192\.168\./.test(a) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(a) ||
    /^169\.254\./.test(a) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a) ||
    /^f[cd][0-9a-f]{2}:/.test(a) ||
    /^fe80:/.test(a)
  ) {
    return 'private';
  }
  return 'public';
}

/**
 * The network an address is in: its /24 for IPv4, its /48 for IPv6, written as a CIDR range
 * TRUST_PROXY accepts. Enough to trust a proxy's range without logging any one host.
 */
export function addressPrefix(addr: string | undefined): string | undefined {
  if (!addr) return undefined;
  const a = addr
    .trim()
    .replace(/^::ffff:/i, '')
    .toLowerCase();
  if (isIP(a) === 4) return `${a.split('.').slice(0, 3).join('.')}.0/24`;
  if (isIP(a) !== 6 || a.includes('.')) return undefined;
  const [head = '', tail] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return `${groups
    .slice(0, 3)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/48`;
}

function forwardedFor(req: FastifyRequest): string[] {
  const xff = req.headers['x-forwarded-for'];
  return (Array.isArray(xff) ? xff.join(',') : (xff ?? ''))
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

/**
 * Logs how requests reach the API, so TRUST_PROXY can be set from what production shows.
 * Hostinger's runtime log keeps only the message, so it is all in the message.
 *
 * - `proxy shape:` for the first requests after a start: the socket and the kinds of the
 *   X-Forwarded-For entries, never an address.
 * - `proxy hop:` once per new network seen as the last X-Forwarded-For entry when the peer is
 *   loopback. Behind Hostinger that entry is the CDN node LiteSpeed got the request from,
 *   not a visitor, and only its /24 or /48 is logged. Trusting those ranges (plus loopback)
 *   makes the visitor the address the CDN appended.
 */
function logProxyShape(app: FastifyInstance, samples = 20, maxHops = 200): void {
  let left = samples;
  const hops = new Set<string>();
  app.addHook('onRequest', async (req) => {
    const entries = forwardedFor(req);
    if (addressKind(req.socket.remoteAddress) === 'loopback' && hops.size < maxHops) {
      const hop = addressPrefix(entries.at(-1));
      if (hop && !hops.has(hop)) {
        hops.add(hop);
        req.log.info(`proxy hop: ${hop} (xff entries=${entries.length})`);
      }
    }
    if (left <= 0) return;
    left -= 1;
    const socket = req.socket.remoteAddress === undefined ? 'unix' : 'tcp';
    const others = ['x-real-ip', 'true-client-ip', 'cf-connecting-ip', 'x-client-ip', 'forwarded']
      .filter((h) => req.headers[h] !== undefined)
      .join(',');
    req.log.info(
      `proxy shape: socket=${socket} peer=${addressKind(req.socket.remoteAddress)} ` +
        `xff=[${entries.map(addressKind).join(',')}] ip=${addressKind(req.ip)} ` +
        `headers=[${others}]`,
    );
  });
}
