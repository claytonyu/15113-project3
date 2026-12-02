import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as config from '../src/config.js';

const paramsDoc = readFileSync(new URL('../specs/PARAMETERS.md', import.meta.url), 'utf8');

/** Reads table rows whose first cell names one or more `CAPS_NAME` parameters. */
function parameterRows() {
  const rows = [];
  for (const line of paramsDoc.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 3) continue;
    const names = [...cells[1].matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map((m) => m[1]);
    if (names.length === 0) continue;
    const values = cells[2].split('/').map((v) => v.trim());
    rows.push({ names, values });
  }
  return rows;
}

function parseValue(text) {
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text !== '' && !Number.isNaN(Number(text))) return Number(text);
  return text;
}

test('PARAMETERS.md parser finds parameters', () => {
  assert.ok(parameterRows().length > 20);
});

test('config exports every parameter named in PARAMETERS.md', () => {
  const missing = parameterRows()
    .flatMap((r) => r.names)
    .filter((name) => !(name in config));
  assert.deepEqual(missing, []);
});

test('config values match PARAMETERS.md', () => {
  for (const { names, values } of parameterRows()) {
    assert.equal(names.length, values.length, `value count for ${names.join(', ')}`);
    names.forEach((name, i) => {
      const expected = parseValue(values[i]);
      const actual = config[name];
      if (typeof expected === 'string') {
        assert.equal(String(actual).toLowerCase(), expected.toLowerCase(), name);
      } else {
        assert.equal(actual, expected, name);
      }
    });
  }
});

/** Reads a definitions table that follows `heading` into { id: { column: value } }. */
function definitionTable(heading) {
  const start = paramsDoc.indexOf(heading);
  assert.ok(start >= 0, `found ${heading}`);
  const lines = paramsDoc.slice(start).split('\n').slice(1);
  const tableLines = [];
  for (const line of lines) {
    if (line.startsWith('|')) tableLines.push(line);
    else if (tableLines.length > 0) break;
  }
  const split = (line) => line.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, ''));
  const header = split(tableLines[0]);
  const result = {};
  for (const line of tableLines.slice(2)) {
    const cells = split(line);
    const entry = {};
    header.forEach((col, i) => {
      if (i > 0 && col !== 'Source') entry[col] = parseValue(cells[i]);
    });
    result[cells[0]] = entry;
  }
  return result;
}

function assertDefinitionsMatch(heading, definitions) {
  const table = definitionTable(heading);
  assert.deepEqual(Object.keys(definitions).sort(), Object.keys(table).sort(), heading);
  for (const [id, expected] of Object.entries(table)) {
    assert.equal(definitions[id].id, id);
    assert.equal(typeof definitions[id].name, 'string');
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(definitions[id][key], value, `${id}.${key}`);
    }
  }
}

test('enemy definitions match PARAMETERS.md', () => {
  assertDefinitionsMatch('Enemy definitions', config.ENEMY_DEFINITIONS);
  for (const def of Object.values(config.ENEMY_DEFINITIONS)) {
    assert.ok('sprite' in def, `${def.id} has a sprite`);
  }
});

test('weapon definitions match PARAMETERS.md', () => {
  assertDefinitionsMatch('Weapon definitions', config.WEAPON_DEFINITIONS);
});

test('armor definitions match PARAMETERS.md', () => {
  assertDefinitionsMatch('Armor definitions', config.ARMOR_DEFINITIONS);
});

test('double-down powerup is defined', () => {
  assert.equal(config.POWERUP_DEFINITIONS.double_down.id, 'double_down');
});
