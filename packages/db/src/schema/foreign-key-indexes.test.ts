import { expect, it } from 'bun:test';
import { is } from 'drizzle-orm';
import { getTableConfig, PgDialect, PgTable } from 'drizzle-orm/pg-core';

const dialect = new PgDialect();

const schemaTables = async (): Promise<ReadonlyArray<PgTable>> => {
  const files = [
    ...new globalThis.Bun.Glob('!(*.test).ts').scanSync(import.meta.dir),
  ];
  const modules: ReadonlyArray<Record<string, unknown>> = await Promise.all(
    files.map((file) => import(`./${file}`)),
  );
  return modules.flatMap((module) =>
    Object.values(module).filter((value) => is(value, PgTable)),
  );
};

type TableConfig = ReturnType<typeof getTableConfig>;
type TableIndex = TableConfig['indexes'][number];

const firstIndexColumn = (index: TableIndex): string | undefined => {
  const [column] = index.config.columns;
  return column !== undefined && 'name' in column ? column.name : undefined;
};

// Rows whose foreign key is null refer to nothing, so an index that leaves
// only those out still finds every reference.
const findsEveryReference = (table: TableConfig, index: TableIndex): boolean =>
  index.config.where === undefined ||
  dialect.sqlToQuery(index.config.where).sql ===
    `"${table.name}"."${firstIndexColumn(index)}" is not null`;

const indexedColumns = (table: TableConfig): ReadonlySet<string | undefined> =>
  new Set([
    ...table.indexes
      .filter((index) => findsEveryReference(table, index))
      .map(firstIndexColumn),
    ...table.primaryKeys.map((key) => key.columns[0]?.name),
    ...table.uniqueConstraints.map((unique) => unique.columns[0]?.name),
    ...table.columns
      .filter((column) => column.primary || column.isUnique)
      .map((column) => column.name),
  ]);

const unindexedForeignKeys = (table: TableConfig): ReadonlyArray<string> => {
  const indexed = indexedColumns(table);
  return table.foreignKeys
    .map((key) => key.reference().columns.map((column) => column.name))
    .filter((columns) => !columns.some((column) => indexed.has(column)))
    .map((columns) => `${table.name} (${columns.join(', ')})`);
};

// Postgres indexes the referenced side of a foreign key, but not the column
// that refers to it. Without an index that starts with such a column, every
// lookup by it and every delete of a referenced row reads the whole table.
it('has an index for every foreign key', async () => {
  const tables = await schemaTables();
  expect(tables).not.toBeEmpty();
  expect(
    tables.flatMap((table) => unindexedForeignKeys(getTableConfig(table))),
  ).toEqual([]);
});
