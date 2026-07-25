import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as public so guards can skip it: `@Public()`. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
