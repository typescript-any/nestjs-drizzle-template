import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

/** The typed database handle, aware of every table in the schema. */
export type DrizzleDB = NodePgDatabase<typeof schema>;
