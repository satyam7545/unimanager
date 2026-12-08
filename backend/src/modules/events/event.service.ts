import { Event } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { assertOwned } from '../../utils/auth';

export class EventService {
  async getAllEvents(userId: string, start?: string, end?: string): Promise<Event[]> {
    const startDate = start ? new Date(start) : undefined;
    const endDate = end ? new Date(end) : undefined;
    return prisma.event.findMany({
      where: {
        userId,
        AND: [
          startDate ? { startAt: { gte: startDate } } : {},
          endDate ? { endAt: { lte: endDate } } : {},
        ],
      },
      include: {
        subject: { select: { id: true, name: true, color: true } },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  async getEventDetails(id: string, userId: string): Promise<Event> {
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        subject: { select: { id: true, name: true, color: true } },
      },
    });
    return assertOwned(event, userId, 'Event');
  }

  async createEvent(
    userId: string,
    data: {
      title: string;
      description?: string;
      startAt: string;
      endAt: string;
      color: string;
      isAllDay: boolean;
      eventType?: string;
      subjectId?: string | null;
    }
  ): Promise<Event> {
    if (data.subjectId) {
      assertOwned(await prisma.subject.findUnique({ where: { id: data.subjectId } }), userId, 'Subject');
    }

    return prisma.event.create({
      data: {
        userId,
        title: data.title,
        description: data.description || null,
        startAt: new Date(data.startAt),
        endAt: new Date(data.endAt),
        color: data.color,
        isAllDay: data.isAllDay,
        eventType: data.eventType || 'EVENT',
        subjectId: data.subjectId || null,
      },
      include: {
        subject: { select: { id: true, name: true, color: true } },
      },
    });
  }

  async updateEvent(
    id: string,
    userId: string,
    data: {
      title?: string;
      description?: string;
      startAt?: string;
      endAt?: string;
      color?: string;
      isAllDay?: boolean;
      eventType?: string;
      subjectId?: string | null;
    }
  ): Promise<Event> {
    assertOwned(await prisma.event.findUnique({ where: { id } }), userId, 'Event');
    if (data.subjectId) {
      assertOwned(await prisma.subject.findUnique({ where: { id: data.subjectId } }), userId, 'Subject');
    }

    const { startAt, endAt, ...rest } = data;
    return prisma.event.update({
      where: { id },
      data: {
        ...rest,
        ...(startAt ? { startAt: new Date(startAt) } : {}),
        ...(endAt ? { endAt: new Date(endAt) } : {}),
      },
      include: {
        subject: { select: { id: true, name: true, color: true } },
      },
    });
  }

  async deleteEvent(id: string, userId: string): Promise<void> {
    assertOwned(await prisma.event.findUnique({ where: { id } }), userId, 'Event');
    await prisma.event.delete({ where: { id } });
  }
}
