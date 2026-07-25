import { NotFoundException, BadRequestException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

function makeHost(url = '/api/users/x') {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('maps an HttpException to the error envelope', () => {
    const { host, status, json } = makeHost();
    filter.catch(new NotFoundException('User not found'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: { statusCode: 404, message: 'User not found' },
    });
  });

  it('preserves validation message arrays', () => {
    const { host, json } = makeHost();
    filter.catch(new BadRequestException(['email must be an email']), host);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: { statusCode: 400, message: ['email must be an email'] },
      }),
    );
  });

  it('maps an unknown error to a 500 envelope', () => {
    const { host, status, json } = makeHost();
    filter.catch(new Error('boom'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: { statusCode: 500, message: 'Internal server error' },
      }),
    );
  });
});
