import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as config from '../src/config.ts';

const paramsDoc = readFileSync(new URL('../specs/PARAMETERS.md', import.meta.url), 'utf8');

type ParsedValue = boolean | number | string;

/** Config exports looked up by the parameter names read from PARAMETERS.md. */
const configValues: Record<string, unknown> = config;

/** Reads table rows whose first cell names one or more `CAPS_NAME` parameters. */
function parameterRows(): { names: string[]; values: string[] }[] {
  const rows: { names: string[]; values: string[] }[] = [];
  for (const line of paramsDoc.split('\n')) {
    const [, nameCell, valueCell] = line.split('|').map((c) => c.trim());
    if (nameCell === undefined || valueCell === undefined) continue;
    // Group 1 is not optional, so every match has it.
    const names = [...nameCell.matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map((m) => m[1]!);
    if (names.length === 0) continue;
    const values = valueCell.split('/').map((v) => v.trim());
    rows.push({ names, values });
  }
  return rows;
}

function parseValue(text: string): ParsedValue {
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
      // The count check above keeps i in range of values.
      const expected = parseValue(values[i]!);
      const actual = configValues[name];
      if (typeof expected === 'string') {
        assert.equal(String(actual).toLowerCase(), expected.toLowerCase(), name);
      } else {
        assert.equal(actual, expected, name);
      }
    });
  }
});

/** Reads a definitions table that follows `heading` into { id: { column: value } }. */
function definitionTable(heading: string): Record<string, Record<string, ParsedValue>> {
  const start = paramsDoc.indexOf(heading);
  assert.ok(start >= 0, `found ${heading}`);
  const lines = paramsDoc.slice(start).split('\n').slice(1);
  const tableLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('|')) tableLines.push(line);
    else if (tableLines.length > 0) break;
  }
  const split = (line: string): string[] =>
    line.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, ''));
  const headerLine = tableLines[0];
  assert.ok(headerLine !== undefined, `${heading} has a table`);
  const header = split(headerLine);
  const result: Record<string, Record<string, ParsedValue>> = {};
  for (const line of tableLines.slice(2)) {
    const cells = split(line);
    const id = cells[0];
    assert.ok(id !== undefined, `${heading} row has an id`);
    const entry: Record<string, ParsedValue> = {};
    header.forEach((col, i) => {
      if (i > 0 && col !== 'Source') {
        const cell = cells[i];
        assert.ok(cell !== undefined, `${heading} ${id} has a ${col} cell`);
        entry[col] = parseValue(cell);
      }
    });
    result[id] = entry;
  }
  return result;
}

function assertDefinitionsMatch(heading: string, definitions: Record<string, Record<string, unknown>>) {
  const table = definitionTable(heading);
  assert.deepEqual(Object.keys(definitions).sort(), Object.keys(table).sort(), heading);
  for (const [id, expected] of Object.entries(table)) {
    const definition = definitions[id];
    assert.ok(definition !== undefined, `${heading} has ${id}`);
    assert.equal(definition.id, id);
    assert.equal(typeof definition.name, 'string');
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(definition[key], value, `${id}.${key}`);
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
