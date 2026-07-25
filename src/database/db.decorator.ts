import { Inject } from '@nestjs/common';

/** DI token for the typed Drizzle instance. Provided by `DatabaseModule`. */
export const DB = Symbol('DB');

/**
 * Injects the typed Drizzle database instance:
 *   constructor(@InjectDb() private readonly db: DrizzleDB) {}
 */
export const InjectDb = (): ParameterDecorator => Inject(DB);
