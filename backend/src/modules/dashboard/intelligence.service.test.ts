import { IntelligenceService } from './intelligence.service';
import { computeDailyStudyHours, computeWeeklyStudyHours } from './studyHours';
import type { Task, Assignment, Event, Subject } from '@prisma/client';

describe('IntelligenceService', () => {
  const service = new IntelligenceService();
  const fixedNow = new Date('2026-05-10T10:00:00.000Z');

  const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: 'task-1',
    title: 'Default Task',
    status: 'TODO',
    priority: 'MEDIUM',
    order: 0,
    columnId: 'col-todo',
    projectId: null,
    assignmentId: null,
    subjectId: null,
    parentId: null,
    estimatedMinutes: 30,
    actualMinutes: null,
    date: null,
    timeSlot: null,
    userId: 'user-1',
    createdAt: fixedNow,
    updatedAt: fixedNow,
    ...overrides,
  });

  const makeAssignment = (overrides: Partial<Assignment> = {}): Assignment => ({
    id: 'ass-1',
    title: 'Lab Report',
    description: null,
    priority: 'MEDIUM',
    status: 'PENDING',
    deadline: new Date('2026-05-12T10:00:00.000Z'),
    estimatedHours: 2,
    subjectId: null,
    semester: null,
    userId: 'user-1',
    createdAt: fixedNow,
    updatedAt: fixedNow,
    ...overrides,
  });

  const makeEvent = (overrides: Partial<Event> = {}): Event => ({
    id: 'ev-1',
    title: 'Algorithms Exam',
    description: null,
    startAt: new Date('2026-05-12T10:00:00.000Z'),
    endAt: new Date('2026-05-12T12:00:00.000Z'),
    color: '#3B82F6',
    isAllDay: false,
    eventType: 'EXAM',
    subjectId: 'subj-1',
    userId: 'user-1',
    createdAt: fixedNow,
    updatedAt: fixedNow,
    ...overrides,
  });

  it('detects exam events by eventType or title', () => {
    expect(service.isExamEvent(makeEvent({ title: 'Lecture', eventType: 'EXAM' }))).toBe(true);
    expect(service.isExamEvent(makeEvent({ title: 'Midterm Review', eventType: 'OTHER' }))).toBe(true);
    expect(service.isExamEvent(makeEvent({ title: 'Weekly Sync', eventType: 'CLASS' }))).toBe(false);
  });

  it('prioritizes overdue and exam-adjacent tasks deterministically', () => {
    const overdueTask = makeTask({
      id: 't-overdue',
      title: 'Overdue reading',
      priority: 'HIGH',
      date: new Date('2026-05-08T10:00:00.000Z'),
      subjectId: 'subj-1',
    });
    const lowTask = makeTask({
      id: 't-low',
      title: 'Backlog item',
      priority: 'LOW',
    });
    const exam = makeEvent({ subjectId: 'subj-1' });

    const ranked = service.prioritizeTasks([lowTask, overdueTask], [exam], fixedNow);

    expect(ranked[0].id).toBe('t-overdue');
    expect(ranked[0].calculatedPriority).toBe('URGENT');
    expect(ranked[0].priorityReason).toContain('Overdue by');
    expect(ranked[1].id).toBe('t-low');
  });

  it('prioritizes overdue assignments ahead of distant ones', () => {
    const overdueAss = makeAssignment({
      id: 'a-overdue',
      deadline: new Date('2026-05-09T10:00:00.000Z'),
      priority: 'HIGH',
    });
    const distantAss = makeAssignment({
      id: 'a-distant',
      deadline: new Date('2026-05-25T10:00:00.000Z'),
      priority: 'LOW',
    });

    const ranked = service.prioritizeAssignments([distantAss, overdueAss], [], fixedNow);
    expect(ranked[0].id).toBe('a-overdue');
    expect(ranked[0].calculatedPriority).toBe('URGENT');
  });

  it('recommends in-progress tasks first in getWhatToWorkOnNow', () => {
    const inProgress = makeTask({ id: 't-active', status: 'IN_PROGRESS', title: 'Active Task' });
    const prioritized = service.prioritizeTasks([inProgress], [], fixedNow);

    const rec = service.getWhatToWorkOnNow(prioritized, [], [], fixedNow);
    expect(rec).not.toBeNull();
    expect(rec?.type).toBe('TASK');
    expect(rec?.taskId).toBe('t-active');
  });

  it('computes semester health and flags AT_RISK subjects with overdue items', () => {
    const subject: Subject & { assignments: Assignment[]; tasks: Task[]; events: Event[] } = {
      id: 'subj-1',
      name: 'Algorithms',
      color: '#10B981',
      semester: 'Spring',
      userId: 'user-1',
      createdAt: fixedNow,
      updatedAt: fixedNow,
      assignments: [
        makeAssignment({ id: 'a1', deadline: new Date('2026-05-08T00:00:00.000Z'), status: 'PENDING' }),
        makeAssignment({ id: 'a2', deadline: new Date('2026-05-09T00:00:00.000Z'), status: 'PENDING' }),
      ],
      tasks: [],
      events: [makeEvent({ subjectId: 'subj-1' })],
    };

    const health = service.getSemesterHealth([subject], fixedNow);
    expect(health).toHaveLength(1);
    expect(health[0].status).toBe('AT_RISK');
    expect(health[0].overdueCount).toBe(2);
    expect(health[0].upcomingExamDays).toBe(2);
  });

  it('computes workload metrics and overdue recovery deterministically', () => {
    const overdueTask = makeTask({ id: 't1', date: new Date('2026-05-07T00:00:00.000Z') });
    const overdueAss = makeAssignment({ id: 'a1', deadline: new Date('2026-05-08T00:00:00.000Z') });

    const recovery = service.getOverdueRecovery([overdueTask], [overdueAss], fixedNow);
    expect(recovery.map((r) => r.id)).toEqual(['t1', 'a1']);

    const workload = service.getWorkloadAnalysis([], [makeAssignment({ deadline: new Date('2026-05-10T18:00:00.000Z'), estimatedHours: 40 })], [], fixedNow);
    expect(workload.isOverloaded).toBe(true);
    expect(workload.totalHours).toBe(40);
  });
});

describe('studyHours helpers', () => {
  it('computes weekly and 7-day daily proxy study hours', () => {
    const now = new Date('2026-05-10T12:00:00.000Z');
    const tasks = [
      { updatedAt: new Date('2026-05-10T09:00:00.000Z') },
      { updatedAt: new Date('2026-05-10T11:00:00.000Z') },
      { updatedAt: new Date('2026-05-08T15:00:00.000Z') },
    ];

    expect(computeWeeklyStudyHours(3)).toBe(4.5);
    const daily = computeDailyStudyHours(tasks, now, 'en-US');
    expect(daily).toHaveLength(7);
    expect(daily[6].hrs).toBe(3.0);
    expect(daily[4].hrs).toBe(1.5);
    expect(daily[0].hrs).toBe(0);
  });
});
