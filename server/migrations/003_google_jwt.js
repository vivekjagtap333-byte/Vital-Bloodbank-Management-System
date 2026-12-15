async function query(connection, sql, values = []) {
  const [rows] = await connection.execute(sql, values);
  return rows;
}

export async function up(connection) {
  const columns = [
    ['google_sub', 'VARCHAR(255) NULL'],
    ['email_verified', 'BOOLEAN NOT NULL DEFAULT FALSE'],
    ['picture_url', 'VARCHAR(2048) NULL'],
    ['given_name', 'VARCHAR(120) NULL'],
    ['family_name', 'VARCHAR(120) NULL'],
    ['locale', 'VARCHAR(35) NULL'],
  ];
  for (const [column, definition] of columns) {
    const exists = await query(connection,
      'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1', ['users', column]);
    if (!exists.length) await connection.query(`ALTER TABLE users ADD COLUMN \`${column}\` ${definition}`);
  }

  const [passwordColumn] = await query(connection,
    'SELECT is_nullable AS isNullable FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', ['users', 'password_hash']);
  if (passwordColumn?.isNullable === 'NO') await connection.query('ALTER TABLE users MODIFY password_hash VARCHAR(100) NULL');

  const googleIndex = await query(connection,
    'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1', ['users', 'users_google_sub_unique']);
  if (!googleIndex.length) await connection.query('ALTER TABLE users ADD UNIQUE KEY users_google_sub_unique (google_sub)');

  await connection.query(`CREATE TABLE IF NOT EXISTS auth_sessions (
    id CHAR(36) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    refresh_token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY auth_sessions_refresh_hash_unique (refresh_token_hash),
    KEY auth_sessions_user_idx (user_id),
    KEY auth_sessions_expiry_idx (expires_at),
    CONSTRAINT auth_sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
}
