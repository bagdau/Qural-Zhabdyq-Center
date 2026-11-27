import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { Asset, Check, HttpError, InspectionPlan, User } from './types.js';
import { validateAsset, validateCheck, validateCheckEdit, validatePlan } from './validation.js';

const projection = `select c.id,c.name,c.room,c.building,c.inventory_no as "inventoryNo",c.status,c.notes,
 c.created_at as "createdAt",c.updated_at as "updatedAt",
 coalesce(s.model,'') as cpu,coalesce(s.serial_number,'') as "systemSerial",
 coalesce(m.model,'') as monitor,coalesce(m.serial_number,'') as "monitorSerial",
 coalesce(k.model,'') as keyboard,coalesce(k.serial_number,'') as "keyboardSerial",
 coalesce(o.model,'') as mouse,coalesce(o.serial_number,'') as "mouseSerial"
 from campusasset.computers c
 left join campusasset.components s on s.computer_id=c.id and s.kind='system'
 left join campusasset.components m on m.computer_id=c.id and m.kind='monitor'
 left join campusasset.components k on k.computer_id=c.id and k.kind='keyboard'
 left join campusasset.components o on o.computer_id=c.id and o.kind='mouse'
 where c.deleted_at is null`;
const inspectionFields = `id,computer_id as "assetId",inspector,result,note,checked_at as "checkedAt"`;
const planFields = `id,computer_id as "assetId",title,due_date as "dueDate",status,created_at as "createdAt",completed_at as "completedAt",inspection_id as "checkId"`;
type Queryable = Pick<pg.PoolClient, 'query'>;
async function transaction<T>(pool: pg.Pool, work: (db: pg.PoolClient) => Promise<T>, start = 'begin'): Promise<T> {
  const db = await pool.connect(); let discard = false;
  try { await db.query(start); const result = await work(db); await db.query('commit'); return result; }
  catch (error) { try { await db.query('rollback'); } catch { discard = true; } throw error; }
  finally { db.release(discard); }
}
async function one(db: Queryable, id: string): Promise<Asset | null> { return (await db.query<Asset>(projection + ' and c.id=$1', [id])).rows[0] || null; }
async function checks(db: Queryable, id?: string): Promise<Check[]> {
  return (await db.query<Check>(`select ${inspectionFields} from campusasset.inspections where deleted_at is null${id ? ' and computer_id=$1' : ''} order by checked_at desc,sequence_no desc`, id ? [id] : [])).rows;
}
async function writeComponents(db: Queryable, asset: Asset): Promise<void> {
  await db.query(`insert into campusasset.components (computer_id,kind,model,serial_number)
   values ($1,'system',$2,$3),($1,'monitor',$4,$5),($1,'keyboard',$6,$7),($1,'mouse',$8,$9)
   on conflict (computer_id,kind) do update set model=excluded.model,serial_number=excluded.serial_number`,
  [asset.id,asset.cpu,asset.systemSerial,asset.monitor,asset.monitorSerial,asset.keyboard,asset.keyboardSerial,asset.mouse,asset.mouseSerial]);
}
async function audit(db: Queryable, user: User, action: string, id: string | null = null, details: Record<string, unknown> = {}): Promise<void> {
  await db.query('insert into campusasset.audit_events (actor_id,actor_email,action,asset_id,details) values ($1,$2,$3,$4,$5::jsonb)', [user.id,user.email,action,id,JSON.stringify(details)]);
}
export function makeStore(pool: pg.Pool) {
  return {
    async ready(): Promise<void> { await pool.query('select 1 from campusasset.computers limit 0'); },
    async list(): Promise<Asset[]> { return (await pool.query<Asset>(projection + ' order by c.id')).rows; },
    async checks(): Promise<Check[]> { return checks(pool); },
    async plans(): Promise<InspectionPlan[]> {
      return (await pool.query<InspectionPlan>(`select ${planFields} from campusasset.inspection_plans p
        where status <> 'cancelled' and exists (select 1 from campusasset.computers c where c.id=p.computer_id and c.deleted_at is null)
        order by due_date,created_at,id`)).rows;
    },
    async createPlan(body: Record<string, unknown>): Promise<InspectionPlan | null> {
      const plan = validatePlan(body,true);
      return transaction(pool, async db => {
        const asset = await db.query('select id from campusasset.computers where id=$1 and deleted_at is null for update',[plan.assetId]);
        if (!asset.rowCount) return null;
        return (await db.query<InspectionPlan>(`insert into campusasset.inspection_plans (id,computer_id,title,due_date)
          values ($1,$2,$3,$4) returning ${planFields}`,[randomUUID(),plan.assetId,plan.title,plan.dueDate])).rows[0]!;
      });
    },
    async updatePlan(id: string, body: Record<string, unknown>): Promise<InspectionPlan | null> {
      const plan = validatePlan(body,false);
      return (await pool.query<InspectionPlan>(`update campusasset.inspection_plans set title=coalesce($2,title),due_date=coalesce($3,due_date),updated_at=now()
        where id=$1 and status='planned' returning ${planFields}`,[id,plan.title ?? null,plan.dueDate ?? null])).rows[0] || null;
    },
    async cancelPlan(id: string): Promise<boolean> {
      return (await pool.query(`update campusasset.inspection_plans set status='cancelled',updated_at=now()
        where id=$1 and status='planned'`,[id])).rowCount !== 0;
    },
    async passport(id: string): Promise<{asset: Asset; checks: Check[]} | null> {
      return transaction(pool, async db => { const asset = await one(db,id); return asset ? { asset, checks: await checks(db,id) } : null; }, 'begin isolation level repeatable read read only');
    },
    async exists(id: string): Promise<boolean> { return (await pool.query('select 1 from campusasset.computers where id=$1 and deleted_at is null',[id])).rowCount !== 0; },
    async exportFor(user: User): Promise<Asset[]> { return transaction(pool, async db => { const assets = (await db.query<Asset>(projection + ' order by c.id')).rows; await audit(db,user,'asset.export'); return assets; }); },
    async create(body: Record<string, unknown>, user: User): Promise<Asset> {
      const asset = validateAsset(body);
      return transaction(pool, async db => {
        const result = await db.query(`insert into campusasset.computers (id,name,room,building,inventory_no,status,notes)
         values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do update set name=excluded.name,room=excluded.room,building=excluded.building,
         inventory_no=excluded.inventory_no,status=excluded.status,notes=excluded.notes,created_at=now(),updated_at=now(),deleted_at=null
         where campusasset.computers.deleted_at is not null`,[asset.id,asset.name,asset.room,asset.building,asset.inventoryNo,asset.status,asset.notes]);
        if (!result.rowCount) throw new HttpError(400,'Мұндай ID бұрын тіркелген.');
        await writeComponents(db,asset); await audit(db,user,'asset.create',asset.id);
        return (await one(db,asset.id))!;
      });
    },
    async update(id: string, body: Record<string, unknown>, user: User): Promise<Asset | null> {
      const asset = validateAsset(body,id);
      return transaction(pool, async db => {
        const result = await db.query(`update campusasset.computers set name=$2,room=$3,building=$4,inventory_no=$5,status=$6,notes=$7,updated_at=now() where id=$1 and deleted_at is null`,
          [id,asset.name,asset.room,asset.building,asset.inventoryNo,asset.status,asset.notes]);
        if (!result.rowCount) return null;
        await writeComponents(db,asset); await audit(db,user,'asset.update',id); return one(db,id);
      });
    },
    async remove(id: string, user: User): Promise<boolean> {
      return transaction(pool, async db => { const result = await db.query('update campusasset.computers set deleted_at=now() where id=$1 and deleted_at is null',[id]); if (result.rowCount) { await db.query("update campusasset.inspection_plans set status='cancelled',updated_at=now() where computer_id=$1 and status='planned'",[id]); await audit(db,user,'asset.delete',id); } return Boolean(result.rowCount); });
    },
    async updateCheck(id: string, body: Record<string, unknown>, user: User): Promise<Check | null> {
      const change = validateCheckEdit(body);
      return transaction(pool, async db => {
        const before = (await db.query<Check>(`select ${inspectionFields} from campusasset.inspections where id=$1 and deleted_at is null for update`,[id])).rows[0];
        if (!before) return null;
        const assetId = change.assetId ?? before.assetId;
        const checkedAt = change.checkedAt ?? before.checkedAt;
        if (assetId !== before.assetId) {
          const target = await db.query('select id from campusasset.computers where id=$1 and deleted_at is null for update',[assetId]);
          if (!target.rowCount) throw new HttpError(404,'Жабдық табылмады.');
          await db.query(`update campusasset.inspection_plans set status='planned',completed_at=null,inspection_id=null,updated_at=now()
            where inspection_id=$1`,[id]);
        }
        const updated = (await db.query<Check>(`update campusasset.inspections set computer_id=$2,result=$3,note=$4,checked_at=$5,updated_at=now()
          where id=$1 and deleted_at is null returning ${inspectionFields}`,
          [id,assetId,change.result ?? before.result,change.note ?? before.note,checkedAt])).rows[0]!;
        if (assetId !== before.assetId) {
          await db.query(`update campusasset.inspection_plans set status='completed',completed_at=$2,inspection_id=$3,updated_at=now()
            where id=(select id from campusasset.inspection_plans where computer_id=$1 and status='planned' order by due_date,created_at,id limit 1 for update)`,
            [assetId,updated.checkedAt,id]);
        } else if (change.checkedAt) {
          await db.query('update campusasset.inspection_plans set completed_at=$2,updated_at=now() where inspection_id=$1',[id,updated.checkedAt]);
        }
        await audit(db,user,'check.update',assetId,{checkId:id,before,after:updated});
        return updated;
      });
    },
    async deleteCheck(id: string, user: User): Promise<boolean> {
      return transaction(pool, async db => {
        const before = (await db.query<Check>(`select ${inspectionFields} from campusasset.inspections where id=$1 and deleted_at is null for update`,[id])).rows[0];
        if (!before) return false;
        await db.query(`update campusasset.inspection_plans set status='planned',completed_at=null,inspection_id=null,updated_at=now()
          where inspection_id=$1`,[id]);
        await db.query('update campusasset.inspections set deleted_at=now(),updated_at=now() where id=$1',[id]);
        await audit(db,user,'check.delete',before.assetId,{checkId:id,before});
        return true;
      });
    },
    async addCheck(id: string, body: Record<string, unknown>, user: User): Promise<Check | null> {
      const check = validateCheck(body);
      return transaction(pool, async db => {
        const previous = await db.query<Check & { inspector_id: string; deleted_at: string | null }>(`select ${inspectionFields},inspector_id,deleted_at from campusasset.inspections where submission_id=$1`,[check.submissionId]);
        if (previous.rows[0]) {
          if (previous.rows[0].inspector_id !== user.id || previous.rows[0].assetId !== id) throw new HttpError(409,'Жіберу идентификаторы басқа тексеруге тиесілі.');
          if (previous.rows[0].deleted_at) throw new HttpError(409,'Бұл жіберілген тексеру әкімшімен жойылған.');
          const { inspector_id: _inspectorId, deleted_at: _deletedAt, ...saved } = previous.rows[0]; return saved;
        }
        const asset = await db.query('select id from campusasset.computers where id=$1 and deleted_at is null for update',[id]);
        if (!asset.rowCount) return null;
        const inserted = await db.query<Check>(`insert into campusasset.inspections (id,computer_id,inspector_id,inspector,result,note,submission_id)
          values ($1,$2,$3,$4,$5,$6,$7) on conflict (submission_id) where submission_id is not null do nothing returning ${inspectionFields}`,
          [randomUUID(),id,user.id,user.name,check.result,check.note,check.submissionId]);
        if (inserted.rows[0]) {
          await db.query(`update campusasset.inspection_plans set status='completed',completed_at=$2,inspection_id=$3,updated_at=now()
            where id=(select id from campusasset.inspection_plans where computer_id=$1 and status='planned' order by due_date,created_at,id limit 1 for update)`,
            [id,inserted.rows[0].checkedAt,inserted.rows[0].id]);
          return inserted.rows[0];
        }
        const raced = await db.query<Check & { inspector_id: string; deleted_at: string | null }>(`select ${inspectionFields},inspector_id,deleted_at from campusasset.inspections where submission_id=$1`,[check.submissionId]);
        if (raced.rows[0]?.inspector_id !== user.id || raced.rows[0]?.assetId !== id) throw new HttpError(409,'Жіберу идентификаторы басқа тексеруге тиесілі.');
        if (raced.rows[0].deleted_at) throw new HttpError(409,'Бұл жіберілген тексеру әкімшімен жойылған.');
        const { inspector_id: _inspectorId, deleted_at: _deletedAt, ...saved } = raced.rows[0]; return saved;
      });
    }
  };
}
