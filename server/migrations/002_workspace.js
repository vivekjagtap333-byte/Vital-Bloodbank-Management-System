const workspaceId = '00000000-0000-4000-8000-000000000001';
const tables = {
  donor: { id: 'donor_id', unique: ['phone', 'email'] },
  hospital: { id: 'hospital_id', unique: ['phone'] },
  recipient: { id: 'recipient_id', unique: ['phone'] },
  blood_bank: { id: 'bank_id', unique: ['email'] },
  blood_stock: { id: 'stock_id', unique: [] },
  blood_donation: { id: 'donation_id', unique: [] },
  blood_request: { id: 'request_id', unique: [] },
  appointment: { id: 'appointment_id', unique: [] },
};

async function rows(connection, sql, values = []) {
  const [result] = await connection.execute(sql, values);
  return result;
}

async function ensureWorkspaceColumn(connection, table) {
  const exists = await rows(connection,
    'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = \'organization_id\'', [table]);
  if (!exists.length) await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN organization_id CHAR(36) NULL`);
  await connection.execute(`UPDATE \`${table}\` SET organization_id = ? WHERE organization_id IS NULL`, [workspaceId]);
  await connection.query(`ALTER TABLE \`${table}\` MODIFY organization_id CHAR(36) NOT NULL`);
}

async function ensureUniqueIndex(connection, table, name, columns) {
  const exists = await rows(connection,
    'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1', [table, name]);
  if (exists.length) return;
  const columnSql = columns.map((column) => `\`${column}\``).join(', ');
  await connection.query(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${name}\` (${columnSql})`);
}

async function ensureWorkspaceUnique(connection, table, column) {
  const oldIndexes = await rows(connection,
    `SELECT index_name AS indexName FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND non_unique = 0
     GROUP BY index_name HAVING COUNT(*) = 1 AND MAX(column_name) = ?`, [table, column]);
  for (const { indexName } of oldIndexes) {
    if (indexName !== 'PRIMARY') await connection.query(`ALTER TABLE \`${table}\` DROP INDEX \`${indexName}\``);
  }
  await ensureUniqueIndex(connection, table, `${table}_${column}_organization_unique`, [column, 'organization_id']);
}

async function ensureForeignKey(connection, name, childTable, childColumns, parentTable, parentColumns) {
  const exists = await rows(connection,
    'SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND table_name = ? AND constraint_name = ? AND constraint_type = \'FOREIGN KEY\'', [childTable, name]);
  if (exists.length) return;
  const child = childColumns.map((column) => `\`${column}\``).join(', ');
  const parent = parentColumns.map((column) => `\`${column}\``).join(', ');
  await connection.query(`ALTER TABLE \`${childTable}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (${child}) REFERENCES \`${parentTable}\` (${parent})`);
}

export async function up(connection) {
  const required = Object.keys(tables);
  const present = await rows(connection,
    `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (${required.map(() => '?').join(',')})`, required);
  if (present.length !== required.length) {
    const missing = required.filter((name) => !present.some((row) => row.table_name === name));
    throw new Error(`The supplied Blood Bank schema must be imported before migrations. Missing: ${missing.join(', ')}.`);
  }

  await connection.execute('INSERT IGNORE INTO organizations (id, name) VALUES (?, ?)', [workspaceId, 'Imported Blood Bank Workspace']);
  for (const table of Object.keys(tables)) await ensureWorkspaceColumn(connection, table);
  for (const [table, definition] of Object.entries(tables)) {
    await ensureUniqueIndex(connection, table, `${table}_id_organization_unique`, [definition.id, 'organization_id']);
  }
  for (const table of Object.keys(tables)) {
    await ensureForeignKey(connection, `${table}_organization_fk`, table, ['organization_id'], 'organizations', ['id']);
  }
  for (const [table, definition] of Object.entries(tables)) {
    for (const column of definition.unique) await ensureWorkspaceUnique(connection, table, column);
  }
  for (const table of ['donor', 'hospital', 'recipient']) {
    const idColumn = tables[table].id;
    const [{ maxId }] = await rows(connection, `SELECT COALESCE(MAX(\`${idColumn}\`), 0) AS maxId FROM \`${table}\``);
    await connection.execute('INSERT IGNORE INTO record_sequences (entity, next_value) VALUES (?, ?)', [table, maxId]);
  }

  const relations = [
    ['recipient_hospital_workspace_fk', 'recipient', ['hospital_id','organization_id'], 'hospital', ['hospital_id','organization_id']],
    ['blood_stock_bank_workspace_fk', 'blood_stock', ['bank_id','organization_id'], 'blood_bank', ['bank_id','organization_id']],
    ['blood_donation_donor_workspace_fk', 'blood_donation', ['donor_id','organization_id'], 'donor', ['donor_id','organization_id']],
    ['blood_donation_bank_workspace_fk', 'blood_donation', ['bank_id','organization_id'], 'blood_bank', ['bank_id','organization_id']],
    ['blood_request_recipient_workspace_fk', 'blood_request', ['recipient_id','organization_id'], 'recipient', ['recipient_id','organization_id']],
    ['blood_request_hospital_workspace_fk', 'blood_request', ['hospital_id','organization_id'], 'hospital', ['hospital_id','organization_id']],
    ['appointment_donor_workspace_fk', 'appointment', ['donor_id','organization_id'], 'donor', ['donor_id','organization_id']],
    ['appointment_bank_workspace_fk', 'appointment', ['bank_id','organization_id'], 'blood_bank', ['bank_id','organization_id']],
  ];
  for (const [name, child, childColumns, parent, parentColumns] of relations) {
    await ensureForeignKey(connection, name, child, childColumns, parent, parentColumns);
  }
}
