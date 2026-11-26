'use strict';

const fs = require('node:fs/promises');
const { createPool } = require('../lib/database');
const { transaction, writeComponents } = require('../lib/postgres-store');
const { ID_REGEX, validateAsset, validateCheck } = require('../lib/validation');

function legacyDate(value, label) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new Error(`${label}: invalid timestamp`);
  }
  return value;
}

async function importLegacy(pool, source) {
  if (!Array.isArray(source.assets) || !Array.isArray(source.checks)) throw new Error('Expected assets and checks arrays.');
  const assets = source.assets.map(original => ({
    ...validateAsset(original),
    // Preserve the stored strings and timestamps. Validation still enforces the legacy ID and required fields.
    ...Object.fromEntries(Object.entries(original).filter(([key, value]) => key !== 'id'
      && validateAssetFields.has(key) && typeof value === 'string')),
    createdAt: legacyDate(original.createdAt, original.id),
    updatedAt: legacyDate(original.updatedAt, original.id)
  }));
  const checks = source.checks.map(original => {
    validateCheck(original);
    if (typeof original.id !== 'string' || !original.id || !ID_REGEX.test(original.assetId)) throw new Error('Invalid inspection ID.');
    return { ...original, checkedAt: legacyDate(original.checkedAt, original.id), note: original.note ?? '' };
  });
  return transaction(pool, async db => {
    const counts = { assetsImported: 0, assetsSkipped: 0, checksImported: 0, checksSkipped: 0 };
    for (const asset of assets) {
      const { rowCount } = await db.query(`insert into campusasset.computers
        (id,name,room,building,inventory_no,status,notes,created_at,updated_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (id) do nothing`, [
        asset.id, asset.name, asset.room, asset.building, asset.inventoryNo, asset.status, asset.notes, asset.createdAt, asset.updatedAt
      ]);
      counts[rowCount ? 'assetsImported' : 'assetsSkipped']++;
      if (rowCount) await writeComponents(db, asset);
    }
    for (const check of checks) {
      // Legacy deletes intentionally left journal entries behind.
      await db.query(`insert into campusasset.computers (id,name,room,status,created_at,updated_at,deleted_at)
        values ($1,$1,'','Қолданыста емес',$2,$2,$2) on conflict (id) do nothing`, [check.assetId, check.checkedAt]);
      const { rowCount } = await db.query(`insert into campusasset.inspections
        (id,computer_id,inspector,result,note,checked_at) values ($1,$2,$3,$4,$5,$6)
        on conflict (id) do nothing`, [check.id, check.assetId, check.inspector, check.result, check.note, check.checkedAt]);
      counts[rowCount ? 'checksImported' : 'checksSkipped']++;
    }
    return counts;
  });
}
const validateAssetFields = new Set(['name', 'room', 'building', 'inventoryNo', 'status', 'notes', 'cpu', 'systemSerial',
  'monitor', 'monitorSerial', 'keyboard', 'keyboardSerial', 'mouse', 'mouseSerial']);

async function main() {
  const source = JSON.parse(await fs.readFile(process.argv[2] || 'data/db.json', 'utf8'));
  const pool = createPool();
  try {
    const counts = await importLegacy(pool, source);
    console.log(JSON.stringify(counts, null, 2));
  } finally {
    await pool.end();
  }
}

if (require.main === module) main().catch(error => {
  console.error('Import failed. Changes were rolled back if the transaction did not commit.', error.code || error.message);
  process.exitCode = 1;
});
module.exports = { importLegacy };
