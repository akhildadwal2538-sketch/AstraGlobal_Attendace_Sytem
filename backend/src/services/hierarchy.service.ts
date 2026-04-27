import prisma from '../prisma/client';
import { Role } from '@prisma/client';

/**
 * Recursively get all subordinate user IDs for a given user (excluding deleted employees)
 */
export async function getSubordinateIds(userId: string): Promise<string[]> {
  const directReports = await prisma.user.findMany({
    where: { supervisorId: userId, deletedAt: null }, // Exclude deleted
    select: { id: true },
  });

  const ids: string[] = directReports.map(u => u.id);

  for (const report of directReports) {
    const nested = await getSubordinateIds(report.id);
    ids.push(...nested);
  }

  return ids;
}

/**
 * Check if targetUserId is a subordinate of actorUserId
 */
export async function isSubordinate(actorUserId: string, targetUserId: string): Promise<boolean> {
  if (actorUserId === targetUserId) return false;
  const subs = await getSubordinateIds(actorUserId);
  return subs.includes(targetUserId);
}

/**
 * Get all viewable user IDs for a given user (self + subordinates)
 */
export async function getViewableUserIds(userId: string, role: Role): Promise<string[]> {
  if (role === 'AGENT') return [userId];
  const subs = await getSubordinateIds(userId);
  return [userId, ...subs];
}
