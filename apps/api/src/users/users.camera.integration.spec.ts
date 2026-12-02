import { randomUUID } from 'crypto';
import { RequestUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { JourneyService } from '../profiles/journey.service';
import { WallPhotoService } from '../storage/wall-photo.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('camera handoff through the account routes', () => {
  it('sends a shop painting to the same account, then the phone claims it once', async () => {
    const userId = randomUUID();
    const rows = new Map<string, { userId: string; sourceId: string; createdAt: Date }>();
    const prisma = {
      catalogArtwork: {
        findFirst: async ({ where }: { where: { sourceId: string } }) =>
          where.sourceId === '436535' ? { id: 'art', sourceId: '436535' } : null,
      },
      cameraHandoff: {
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { userId: string };
          create: { userId: string; sourceId: string };
          update: { sourceId: string; createdAt: Date };
        }) => {
          const existing = rows.get(where.userId);
          const row = existing
            ? { ...existing, sourceId: update.sourceId, createdAt: update.createdAt }
            : { userId: create.userId, sourceId: create.sourceId, createdAt: new Date() };
          rows.set(row.userId, row);
          return row;
        },
        findFirst: async ({
          where,
        }: {
          where: { userId: string; createdAt: { gte: Date } };
        }) => {
          const row = rows.get(where.userId);
          if (!row || row.createdAt < where.createdAt.gte) return null;
          return row;
        },
        deleteMany: async ({ where }: { where: { userId: string; sourceId: string } }) => {
          const row = rows.get(where.userId);
          if (!row || row.sourceId !== where.sourceId) return { count: 0 };
          rows.delete(where.userId);
          return { count: 1 };
        },
      },
    };
    const users = new UsersService(prisma as unknown as PrismaService, {} as never, {} as JourneyService);
    const routes = new UsersController(users, {} as WallPhotoService);
    const account = { id: userId, email: 'buyer@example.com', roles: [], tokenVersion: 0 } as RequestUser;

    await expect(routes.askCamera(account, { sourceId: 'nope' })).rejects.toMatchObject({
      code: 'INVALID_ARTWORK',
    });
    await expect(routes.askCamera(account, { sourceId: '436535' })).resolves.toEqual({ sent: true });
    await expect(routes.askCamera(account, { sourceId: '437000' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(routes.pendingCamera(account)).resolves.toEqual({ sourceId: '436535' });
    await expect(routes.claimCamera(account, { sourceId: '436535' })).resolves.toEqual({ claimed: true });
    await expect(routes.pendingCamera(account)).resolves.toEqual({ sourceId: null });
  });
});
