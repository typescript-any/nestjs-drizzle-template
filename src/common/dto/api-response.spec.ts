import { toPaginatedResponse } from './api-response';

describe('toPaginatedResponse', () => {
  it('computes derived pagination fields', () => {
    const res = toPaginatedResponse([1, 2], {
      totalNumber: 110,
      pageNumber: 1,
      rowsPerPage: 20,
    });
    expect(res).toEqual({
      success: true,
      data: [1, 2],
      totalNumber: 110,
      pageNumber: 1,
      rowsPerPage: 20,
      totalPages: 6,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it('flags last page correctly', () => {
    const res = toPaginatedResponse([], {
      totalNumber: 110,
      pageNumber: 6,
      rowsPerPage: 20,
    });
    expect(res.totalPages).toBe(6);
    expect(res.hasNextPage).toBe(false);
    expect(res.hasPreviousPage).toBe(true);
  });

  it('handles zero rowsPerPage without dividing by zero', () => {
    const res = toPaginatedResponse([], {
      totalNumber: 0,
      pageNumber: 1,
      rowsPerPage: 0,
    });
    expect(res.totalPages).toBe(0);
    expect(res.hasNextPage).toBe(false);
    expect(res.hasPreviousPage).toBe(false);
  });
});
