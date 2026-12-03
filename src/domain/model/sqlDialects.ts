export const sqlDialects = ['mysql', 'postgres', 'sqlite', 'oracle', 'sqlserver'] as const
export type SqlDialect = typeof sqlDialects[number]
export const dialectNames: Record<SqlDialect, string> = {
  mysql: 'MySQL / MariaDB', postgres: 'PostgreSQL', sqlite: 'SQLite', oracle: 'Oracle', sqlserver: 'Microsoft SQL Server',
}
