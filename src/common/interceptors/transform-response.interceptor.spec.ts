import { firstValueFrom, of } from 'rxjs';
import { StreamableFile } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { TransformResponseInterceptor } from './transform-response.interceptor';
import { Paginated } from '@app/common/dto/paginated';

const ctx = {
  getHandler: () => undefined,
  getClass: () => undefined,
} as unknown as ExecutionContext;
const handlerOf = (value: unknown): CallHandler => ({
  handle: () => of(value),
});
const reflector = (raw = false) =>
  ({ getAllAndOverride: () => raw }) as unknown as Reflector;

describe('TransformResponseInterceptor', () => {
  const interceptor = new TransformResponseInterceptor(reflector());

  it('wraps a plain object as { success, data }', async () => {
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf({ id: 'u1' })),
    );
    expect(out).toEqual({ success: true, data: { id: 'u1' } });
  });

  it('wraps a plain array as { success, data }', async () => {
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf([1, 2, 3])),
    );
    expect(out).toEqual({ success: true, data: [1, 2, 3] });
  });

  it('flattens a Paginated result', async () => {
    const paginated = new Paginated([{ id: 'u1' }], {
      totalNumber: 110,
      pageNumber: 1,
      rowsPerPage: 20,
    });
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf(paginated)),
    );
    expect(out).toEqual({
      success: true,
      data: [{ id: 'u1' }],
      totalNumber: 110,
      pageNumber: 1,
      rowsPerPage: 20,
      totalPages: 6,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it('passes through untouched when handler is @RawResponse()', async () => {
    const raw = new TransformResponseInterceptor(reflector(true));
    const body = { status: 'ok', details: {} };
    const out = await firstValueFrom(raw.intercept(ctx, handlerOf(body)));
    expect(out).toBe(body);
  });

  it('does not wrap a StreamableFile', async () => {
    const file = new StreamableFile(Buffer.from('x'));
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf(file)),
    );
    expect(out).toBe(file);
  });

  it('does not wrap a Buffer', async () => {
    const buf = Buffer.from('binary');
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf(buf)),
    );
    expect(out).toBe(buf);
  });

  it('does not double-wrap an already-enveloped value', async () => {
    const enveloped = { success: true, data: { id: 'u1' } };
    const out = await firstValueFrom(
      interceptor.intercept(ctx, handlerOf(enveloped)),
    );
    expect(out).toBe(enveloped);
  });
});
