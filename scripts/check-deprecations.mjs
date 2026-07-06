#!/usr/bin/env node
/**
 * Deprecation guard (LNX-09).
 *
 * Extracts every field selected in our GraphQL operations and checks them
 * against an introspection schema: fields that no longer exist fail the
 * build; deprecated fields are reported. Run with --schema-file (CI-friendly,
 * offline) or let it introspect the live API using LINEAR_API_KEY.
 *
 *   node scripts/check-deprecations.mjs --schema-file schema.json
 */
import { readFileSync } from "node:fs";
import * as ops from "../dist/api/operations.js";

const args = process.argv.slice(2);
const schemaFileIx = args.indexOf("--schema-file");

async function loadSchema() {
  const query = `query { __schema { types { name kind fields(includeDeprecated: true) { name isDeprecated deprecationReason } } } }`;
  if (schemaFileIx !== -1) {
    return JSON.parse(readFileSync(args[schemaFileIx + 1], "utf8"));
  }
  const key = process.env.LINEAR_API_KEY;
  if (!key) {
    console.log("skip: no --schema-file and no LINEAR_API_KEY set");
    process.exit(0);
  }
  const res = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: key },
    body: JSON.stringify({ query }),
  });
  return (await res.json()).data;
}

// Collect every selected field token from our operation documents.
function usedFields() {
  const fields = new Set();
  for (const [name, value] of Object.entries(ops)) {
    if (typeof value !== "string") continue;
    if (!/^\s*(query|mutation)/.test(value)) continue;
    // Field tokens: identifiers not directly followed by ':' (aliases/args
    // keys) and not GraphQL keywords.
    for (const match of value.matchAll(/(?<![$(])\b([a-zA-Z_][a-zA-Z0-9_]*)\b(?!\s*:)/g)) {
      const token = match[1];
      if (["query", "mutation", "on", "true", "false", "null", "String", "Int", "Boolean", "first", "after"].includes(token)) continue;
      if (/^[A-Z]/.test(token)) continue; // type names / operation names
      fields.add(token);
    }
  }
  return fields;
}

const schema = await loadSchema();
const allFields = new Map(); // name -> { deprecated, reasons[] }
for (const type of schema.__schema.types) {
  for (const field of type.fields ?? []) {
    const existing = allFields.get(field.name) ?? { deprecated: true, reasons: [] };
    // A field name is "safe" if at least one type still exposes it non-deprecated.
    existing.deprecated = existing.deprecated && field.isDeprecated;
    if (field.isDeprecated && field.deprecationReason) existing.reasons.push(`${type.name}.${field.name}: ${field.deprecationReason}`);
    allFields.set(field.name, existing);
  }
}

let missing = 0;
let deprecated = 0;
for (const field of [...usedFields()].sort()) {
  const info = allFields.get(field);
  if (!info) {
    console.error(`MISSING    ${field} — no type in the schema exposes this field`);
    missing++;
  } else if (info.deprecated) {
    console.error(`DEPRECATED ${field} — ${info.reasons[0] ?? "deprecated on every exposing type"}`);
    deprecated++;
  }
}
console.log(`checked ${usedFields().size} field tokens: ${missing} missing, ${deprecated} fully deprecated`);
process.exit(missing > 0 ? 1 : 0);
