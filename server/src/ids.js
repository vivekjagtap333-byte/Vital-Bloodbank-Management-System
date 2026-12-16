import { pool } from './db.js';

export async function allocateId(entity, existingConnection = null) {
  const ownsConnection = !existingConnection;
  const connection = existingConnection || await pool.getConnection();
  try {
    if (ownsConnection) await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT next_value FROM record_sequences WHERE entity = ? FOR UPDATE', [entity]);
    if (!rows.length) throw new Error(`Missing ID sequence for ${entity}; run the database migrations.`);
    const id = Number(rows[0].next_value) + 1;
    if (!Number.isSafeInteger(id)) throw new Error(`ID sequence for ${entity} is exhausted.`);
    await connection.execute('UPDATE record_sequences SET next_value = ? WHERE entity = ?', [id, entity]);
    if (ownsConnection) await connection.commit();
    return id;
  } catch (error) {
    if (ownsConnection) await connection.rollback();
    throw error;
  } finally {
    if (ownsConnection) connection.release();
  }
}
