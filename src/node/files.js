// File helpers for the CLI: size-capped reads, config loading and evidence images. Node-only.
import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/** Refuse input files larger than this (bytes). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Refuse screenshots larger than this (bytes). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Default config file name looked up in the working directory. */
export const CONFIG_NAME = '.uatrc.json';

/**
 * Read a UTF-8 text file with a size cap.
 * @param {string} path
 * @param {number} [max]
 */
export function readText(path, max = MAX_FILE_BYTES) {
  const st = statSync(path);
  if (!st.isFile()) throw new Error(`${path} is not a file`);
  if (st.size > max) throw new Error(`${path} is ${st.size} bytes; the limit is ${max}`);
  return readFileSync(path, 'utf8');
}

/**
 * Validate a config object. Unknown keys are ignored; known keys with the wrong type are errors.
 * @param {unknown} raw
 * @param {string} [where]
 * @returns {{baseUrl?: string, pages?: Record<string, string>, timeout?: number, tester?: string, environment?: string, failUnder?: number}}
 */
export function validateConfig(raw, where = 'config') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${where} must be a JSON object`);
  const r = /** @type {Record<string, unknown>} */ (raw);
  /** @type {Record<string, any>} */
  const cfg = {};
  const bad = (/** @type {string} */ k, /** @type {string} */ want) => new Error(`${where}: "${k}" must be ${want}`);
  for (const k of ['baseUrl', 'tester', 'environment']) {
    if (r[k] === undefined) continue;
    if (typeof r[k] !== 'string') throw bad(k, 'a string');
    cfg[k] = r[k];
  }
  if (cfg.baseUrl !== undefined && !/^https?:\/\//i.test(cfg.baseUrl)) throw bad('baseUrl', 'an http(s) URL');
  if (r.pages !== undefined) {
    if (!r.pages || typeof r.pages !== 'object' || Array.isArray(r.pages)) throw bad('pages', 'an object of page name: path');
    cfg.pages = {};
    for (const [k, v] of Object.entries(r.pages)) {
      if (typeof v !== 'string') throw bad(`pages.${k}`, 'a path string');
      cfg.pages[k] = v;
    }
  }
  for (const k of ['timeout', 'failUnder']) {
    if (r[k] === undefined) continue;
    if (typeof r[k] !== 'number' || !Number.isFinite(r[k]) || /** @type {number} */ (r[k]) < 0) throw bad(k, 'a positive number');
    cfg[k] = r[k];
  }
  return cfg;
}

/**
 * Load a JSON config: explicit path, else ./.uatrc.json if present, else {}.
 * @param {string|undefined} path
 */
export function loadConfig(path) {
  const p = path ?? (existsSync(CONFIG_NAME) ? CONFIG_NAME : undefined);
  if (!p) return {};
  let raw;
  try {
    raw = JSON.parse(readText(p));
  } catch (e) {
    throw new Error(`Could not read config ${p}: ${/** @type {Error} */ (e).message}`);
  }
  return validateConfig(raw, `Config ${p}`);
}

/**
 * Validate a run.json loaded from disk.
 * @param {unknown} raw
 * @returns {import('../report.js').Run}
 */
export function validateRun(raw) {
  const r = /** @type {any} */ (raw);
  if (!r || typeof r !== 'object' || !Array.isArray(r.scenarios)) throw new Error('not a uat-runner run file (no "scenarios" list)');
  const statuses = new Set(['passed', 'failed', 'manual', 'skipped', 'not-run']);
  for (const s of r.scenarios) {
    if (typeof s?.id !== 'string' || typeof s?.name !== 'string' || !Array.isArray(s.steps)) throw new Error('run file: every scenario needs id, name and steps');
    for (const st of s.steps) {
      if (!Number.isInteger(st?.n) || !statuses.has(st.status)) throw new Error(`run file: bad step in ${s.id}`);
      if (st.screenshot !== undefined && (typeof st.screenshot !== 'string' || !/^[\w./-]+\.(?:jpe?g|png|webp)$/i.test(st.screenshot))) throw new Error(`run file: bad screenshot path in ${s.id}`);
    }
  }
  return r;
}

/**
 * Load the screenshots a run refers to as data: URIs. Paths must stay inside the run directory.
 * @param {import('../report.js').Run} run
 * @param {string} dir
 * @returns {Record<string, string>}
 */
export function loadImages(run, dir) {
  /** @type {Record<string, string>} */
  const out = {};
  const base = resolve(dir);
  for (const s of run.scenarios) {
    for (const st of s.steps) {
      if (!st.screenshot) continue;
      const full = resolve(base, st.screenshot);
      if (!full.startsWith(base + sep)) continue;
      try {
        const buf = readFileSync(full);
        if (buf.length > MAX_IMAGE_BYTES) continue;
        const type = /\.png$/i.test(full) ? 'png' : /\.webp$/i.test(full) ? 'webp' : 'jpeg';
        out[st.screenshot] = `data:image/${type};base64,${buf.toString('base64')}`;
      } catch {
        // missing screenshot: the polaroid shows a blank
      }
    }
  }
  return out;
}

