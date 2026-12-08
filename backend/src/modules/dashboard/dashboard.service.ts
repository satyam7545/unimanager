import { prisma } from '../../utils/prisma';
import { intelligenceService } from './intelligence.service';
import { computeDailyStudyHours, computeWeeklyStudyHours } from './studyHours';

export class DashboardService {
  /**
   * Load workspace entities and compute the full dashboard intelligence summary.
   */
  async getSummary(userId: string, semester?: string, now: Date = new Date()) {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const fourteenDaysAgo = new Date(now);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const [
      user,
      allActiveTasks,
      allActiveAssignments,
      allSubjects,
      upcomingEvents,
      todaysClasses,
      recentProjects,
      taskStats,
      habitStats,
      lastWeekCompletedCount,
      recentCompletedTasks
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { studyStreak: true, name: true }
      }),
      prisma.task.findMany({
        where: {
          userId,
          status: { not: 'DONE' }
        },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          order: true,
          columnId: true,
          projectId: true,
          assignmentId: true,
          subjectId: true,
          parentId: true,
          estimatedMinutes: true,
          actualMinutes: true,
          date: true,
          timeSlot: true,
          userId: true,
          createdAt: true,
          updatedAt: true,
          subject: { select: { id: true, name: true, color: true } },
          assignment: { select: { id: true, title: true, deadline: true, subjectId: true } },
          project: { select: { id: true, name: true } }
        },
        orderBy: { updatedAt: 'desc' }
      }),
      prisma.assignment.findMany({
        where: {
          userId,
          status: { not: 'COMPLETED' },
          ...(semester && {
            OR: [
              { semester },
              { subject: { semester } }
            ]
          })
        },
        select: {
          id: true,
          title: true,
          description: true,
          priority: true,
          status: true,
          deadline: true,
          estimatedHours: true,
          subjectId: true,
          semester: true,
          userId: true,
          createdAt: true,
          updatedAt: true,
          subject: { select: { id: true, name: true, color: true } }
        },
        orderBy: { deadline: 'asc' }
      }),
      prisma.subject.findMany({
        where: {
          userId,
          ...(semester && { semester })
        },
        select: {
          id: true,
          name: true,
          color: true,
          semester: true,
          userId: true,
          createdAt: true,
          updatedAt: true,
          assignments: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              deadline: true,
              estimatedHours: true,
              subjectId: true,
              semester: true,
              userId: true,
              createdAt: true,
              updatedAt: true,
              description: true
            }
          },
          tasks: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              order: true,
              columnId: true,
              projectId: true,
              assignmentId: true,
              subjectId: true,
              parentId: true,
              estimatedMinutes: true,
              actualMinutes: true,
              date: true,
              timeSlot: true,
              userId: true,
              createdAt: true,
              updatedAt: true
            }
          },
          events: {
            select: {
              id: true,
              title: true,
              description: true,
              startAt: true,
              endAt: true,
              color: true,
              isAllDay: true,
              eventType: true,
              subjectId: true,
              userId: true,
              createdAt: true,
              updatedAt: true
            }
          }
        }
      }),
      prisma.event.findMany({
        where: {
          userId,
          startAt: { gte: startOfToday }
        },
        select: {
          id: true,
          title: true,
          description: true,
          startAt: true,
          endAt: true,
          color: true,
          isAllDay: true,
          eventType: true,
          subjectId: true,
          userId: true,
          createdAt: true,
          updatedAt: true,
          subject: { select: { id: true, name: true, color: true } }
        },
        orderBy: { startAt: 'asc' },
        take: 15
      }),
      prisma.event.findMany({
        where: {
          userId,
          startAt: { gte: startOfToday, lte: endOfToday }
        },
        select: {
          id: true,
          title: true,
          description: true,
          startAt: true,
          endAt: true,
          color: true,
          isAllDay: true,
          eventType: true,
          subjectId: true,
          userId: true,
          createdAt: true,
          updatedAt: true,
          subject: { select: { id: true, name: true, color: true } }
        },
        orderBy: { startAt: 'asc' }
      }),
      prisma.project.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 3
      }),
      prisma.task.groupBy({
        by: ['status'],
        where: {
          userId,
          updatedAt: { gte: sevenDaysAgo }
        },
        _count: { _all: true }
      }),
      prisma.habit.findMany({
        where: { userId },
        include: {
          logs: {
            where: { completedAt: { gte: sevenDaysAgo } }
          }
        }
      }),
      prisma.task.count({
        where: {
          userId,
          status: { in: ['DONE', 'COMPLETED'] },
          updatedAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo }
        }
      }),
      prisma.task.findMany({
        where: {
          userId,
          status: { in: ['DONE', 'COMPLETED'] },
          updatedAt: { gte: sevenDaysAgo }
        },
        select: { updatedAt: true }
      })
    ]);

    const upcomingExams = upcomingEvents.filter((e) => intelligenceService.isExamEvent(e));
    const prioritizedTasks = intelligenceService.prioritizeTasks(allActiveTasks, upcomingExams, now);
    const prioritizedAssignments = intelligenceService.prioritizeAssignments(allActiveAssignments, upcomingExams, now);
    const whatToWorkOnNow = intelligenceService.getWhatToWorkOnNow(
      prioritizedTasks,
      prioritizedAssignments,
      upcomingExams,
      now
    );
    const semesterHealth = intelligenceService.getSemesterHealth(allSubjects, now);
    const workloadMetrics = intelligenceService.getWorkloadAnalysis(
      allActiveTasks,
      allActiveAssignments,
      upcomingEvents,
      now
    );
    const overdueItems = intelligenceService.getOverdueRecovery(
      allActiveTasks,
      allActiveAssignments,
      now
    );

    const todaysTasks = prioritizedTasks.filter((t) => {
      if (t.status === 'IN_PROGRESS') return true;
      if (t.date) {
        const tDate = new Date(t.date);
        return tDate >= startOfToday && tDate <= endOfToday;
      }
      return false;
    });

    let completedCount = 0;
    let totalCount = 0;
    taskStats.forEach((group) => {
      const count = group._count._all;
      totalCount += count;
      if (group.status === 'DONE' || group.status === 'COMPLETED') {
        completedCount += count;
      }
    });
    const productivityScore = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;
    const weeklyStudyHours = computeWeeklyStudyHours(completedCount);
    const dailyStudyHours = computeDailyStudyHours(recentCompletedTasks, now, 'en-US');

    let studyHoursTrend = 0;
    if (lastWeekCompletedCount > 0) {
      studyHoursTrend = Math.round(((completedCount - lastWeekCompletedCount) / lastWeekCompletedCount) * 100);
    } else if (completedCount > 0) {
      studyHoursTrend = 100;
    }

    return {
      name: user?.name || 'Student',
      studyStreak: user?.studyStreak || 0,
      todaysTasks,
      prioritizedTasks: prioritizedTasks.slice(0, 10),
      allActiveTasksCount: allActiveTasks.length,
      upcomingAssignments: prioritizedAssignments.slice(0, 5),
      allActiveAssignmentsCount: allActiveAssignments.length,
      upcomingEvents: upcomingEvents.slice(0, 5),
      todaysClasses,
      upcomingExams: upcomingExams.map((ex) => {
        const daysAway = Math.max(0, Math.ceil((new Date(ex.startAt).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
        return {
          id: ex.id,
          title: ex.title,
          date: ex.startAt,
          daysAway,
          subject: ex.subject
        };
      }),
      whatToWorkOnNow,
      semesterHealth,
      workloadMetrics,
      overdueItems,
      recentProjects,
      weeklyStudyHours,
      productivityScore,
      studyHoursTrend,
      dailyStudyHours,
      habitStats: habitStats.map((h) => ({
        id: h.id,
        name: h.name,
        icon: h.icon,
        completions: h.logs.length,
        target: h.target
      }))
    };
  }
}

export const dashboardService = new DashboardService();
