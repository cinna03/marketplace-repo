import { randomUUID } from 'crypto';
import { ApiError } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { JourneyService } from '../profiles/journey.service';
import { UsersService } from './users.service';

describe('UsersService camera handoff', () => {
  function service(prisma: Record<string, unknown>) {
    return new UsersService(prisma as unknown as PrismaService, {} as never, {} as JourneyService);
  }

  it('refuses a painting id that is not digits', async () => {
    const upsert = jest.fn();
    const handoff = service({
      catalogArtwork: { findFirst: async () => ({ id: 'art' }) },
      cameraHandoff: { upsert },
    });

    await expect(handoff.askCamera(randomUUID(), 'not-a-number')).rejects.toMatchObject({
      code: 'INVALID_ARTWORK',
    } satisfies Partial<ApiError>);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('refuses a painting that is not in the shop', async () => {
    const upsert = jest.fn();
    const handoff = service({
      catalogArtwork: { findFirst: async () => null },
      cameraHandoff: { upsert },
    });

    await expect(handoff.askCamera(randomUUID(), '436535')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('keeps one camera row for the signed-in account', async () => {
    const userId = randomUUID();
    const upsert = jest.fn(async () => ({ userId, sourceId: '436535' }));
    const handoff = service({
      catalogArtwork: { findFirst: async () => ({ id: 'art', sourceId: '436535' }) },
      cameraHandoff: { upsert },
    });

    await expect(handoff.askCamera(userId, '436535')).resolves.toEqual({ sent: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
        create: { userId, sourceId: '436535' },
      }),
    );
  });

  it('hides a camera row older than 90 seconds', async () => {
    let askedAt = 0;
    const findFirst = jest.fn(async (query: { where: { createdAt: { gte: Date } } }) => {
      askedAt = query.where.createdAt.gte.getTime();
      return null;
    });
    const handoff = service({ cameraHandoff: { findFirst } });

    await expect(handoff.pendingCamera(randomUUID())).resolves.toEqual({ sourceId: null });
    expect(askedAt).toBeGreaterThan(Date.now() - 95_000);
    expect(askedAt).toBeLessThanOrEqual(Date.now() - 85_000);
  });

  it('returns a fresh camera row and claim deletes only that row', async () => {
    const userId = randomUUID();
    const deleteMany = jest.fn(async () => ({ count: 1 }));
    const handoff = service({
      cameraHandoff: {
        findFirst: async () => ({ userId, sourceId: '436535', createdAt: new Date() }),
        deleteMany,
      },
    });

    await expect(handoff.pendingCamera(userId)).resolves.toEqual({ sourceId: '436535' });
    await expect(handoff.claimCamera(userId, '436535')).resolves.toEqual({ claimed: true });
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId, sourceId: '436535' } });
  });
});
