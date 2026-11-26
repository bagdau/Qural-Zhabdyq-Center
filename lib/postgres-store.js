'use strict';

const { randomUUID } = require('node:crypto');
const { validateAsset, validateCheck } = require('./validation');

const projection = `
  select c.id, c.name, c.room, c.building, c.inventory_no as "inventoryNo", c.status, c.notes,
         c.created_at as "createdAt", c.updated_at as "updatedAt",
         coalesce(s.model,'') as cpu, coalesce(s.serial_number,'') as "systemSerial",
         coalesce(m.model,'') as monitor, coalesce(m.serial_number,'') as "monitorSerial",
         coalesce(k.model,'') as keyboard, coalesce(k.serial_number,'') as "keyboardSerial",
         coalesce(o.model,'') as mouse, coalesce(o.serial_number,'') as "mouseSerial"
    from campusasset.computers c
    left join campusasset.components s on s.computer_id=c.id and s.kind='system'
    left join campusasset.components m on m.computer_id=c.id and m.kind='monitor'
    left join campusasset.components k on k.computer_id=c.id and k.kind='keyboard'
    left join campusasset.components o on o.computer_id=c.id and o.kind='mouse'
   where c.deleted_at is null`;
const inspectionFields = 'id, computer_id as "assetId", inspector, result, note, checked_at as "checkedAt"';

async function transaction(pool, work, start = 'begin') {
  const connection = await pool.connect();
  let discard;
  try {
    await connection.query(start);
    const result = await work(connection);
    await connection.query('commit');
    return result;
  } catch (error) {
    try { await connection.query('rollback'); } catch (rollbackError) { discard = rollbackError; }
    throw error;
  } finally {
    connection.release(discard);
  }
}

async function writeComponents(db, asset) {
  await db.query(`
    insert into campusasset.components (computer_id, kind, model, serial_number)
    values ($1,'system',$2,$3), ($1,'monitor',$4,$5), ($1,'keyboard',$6,$7), ($1,'mouse',$8,$9)
    on conflict (computer_id, kind) do update set model=excluded.model, serial_number=excluded.serial_number`,
  [asset.id, asset.cpu, asset.systemSerial, asset.monitor, asset.monitorSerial,
    asset.keyboard, asset.keyboardSerial, asset.mouse, asset.mouseSerial]);
}

function input(validate) {
  try { return validate(); } catch (error) { error.status = 400; throw error; }
}

function makePostgresStore(pool) {
  async function one(id, db = pool) {
    return (await db.query(projection + ' and c.id=$1', [id])).rows[0] || null;
  }
  async function checks(id, db = pool) {
    const where = id ? ' where computer_id=$1' : '';
    return (await db.query(`select ${inspectionFields} from campusasset.inspections${where}
      order by checked_at desc, sequence_no desc`, id ? [id] : [])).rows;
  }

  return {
    async list() {
      return (await pool.query(projection + ' order by c.id')).rows;
    },
    checks,
    async passport(id) {
      return transaction(pool, async db => {
        const asset = await one(id, db);
        return asset ? { asset, checks: await checks(id, db) } : null;
      }, 'begin isolation level repeatable read read only');
    },
    async exists(id) {
      const result = await pool.query('select 1 from campusasset.computers where id=$1 and deleted_at is null', [id]);
      return result.rowCount > 0;
    },
    async create(body) {
      const asset = input(() => validateAsset(body));
      return transaction(pool, async db => {
        const { rowCount } = await db.query(`
          insert into campusasset.computers (id,name,room,building,inventory_no,status,notes)
          values ($1,$2,$3,$4,$5,$6,$7)
          on conflict (id) do update set name=excluded.name,room=excluded.room,building=excluded.building,
            inventory_no=excluded.inventory_no,status=excluded.status,notes=excluded.notes,
            created_at=now(),updated_at=now(),deleted_at=null
          where campusasset.computers.deleted_at is not null`,
        [asset.id, asset.name, asset.room, asset.building, asset.inventoryNo, asset.status, asset.notes]);
        if (!rowCount) throw Object.assign(new Error('Мұндай ID бұрын тіркелген.'), { status: 400 });
        await writeComponents(db, asset);
        return one(asset.id, db);
      });
    },
    async update(id, body) {
      const asset = input(() => validateAsset(body, id));
      return transaction(pool, async db => {
        const { rowCount } = await db.query(`update campusasset.computers set name=$2, room=$3, building=$4,
          inventory_no=$5, status=$6, notes=$7, updated_at=now() where id=$1 and deleted_at is null`,
        [id, asset.name, asset.room, asset.building, asset.inventoryNo, asset.status, asset.notes]);
        if (!rowCount) return null;
        await writeComponents(db, asset);
        return one(id, db);
      });
    },
    async remove(id) {
      const { rowCount } = await pool.query('update campusasset.computers set deleted_at=now() where id=$1 and deleted_at is null', [id]);
      return rowCount > 0;
    },
    async addCheck(id, body, user) {
      const check = input(() => validateCheck({ ...body, inspector: user.name }));
      return transaction(pool, async db => {
        const asset = await db.query('select id from campusasset.computers where id=$1 and deleted_at is null for update', [id]);
        if (!asset.rowCount) return null;
        const { rows } = await db.query(`insert into campusasset.inspections (id,computer_id,inspector_id,inspector,result,note)
          values ($1,$2,$3,$4,$5,$6) returning ${inspectionFields}`,
        [randomUUID(), id, user.id, check.inspector, check.result, check.note]);
        return rows[0];
      });
    }
  };
}

module.exports = { makePostgresStore, transaction, writeComponents };
