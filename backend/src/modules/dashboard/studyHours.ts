export const TASK_PROXY_HOURS = 1.5;

export interface DailyStudyHoursEntry {
  day: string;
  hrs: number;
}

/**
 * Compute daily proxy study hours over the past 7 days ending on `now`.
 */
export function computeDailyStudyHours(
  completedTasks: { updatedAt: Date | string }[],
  now: Date = new Date(),
  locale: string | undefined = 'en-US'
): DailyStudyHoursEntry[] {
  return Array.from({ length: 7 }, (_, index) => {
    const dayStart = new Date(now);
    dayStart.setDate(dayStart.getDate() - (6 - index));
    dayStart.setHours(0, 0, 0, 0);

    const nextDay = new Date(dayStart);
    nextDay.setDate(nextDay.getDate() + 1);

    const count = completedTasks.filter((t) => {
      const tDate = new Date(t.updatedAt);
      return tDate >= dayStart && tDate < nextDay;
    }).length;

    return {
      day: dayStart.toLocaleDateString(locale, { weekday: 'short' }),
      hrs: Number((count * TASK_PROXY_HOURS).toFixed(1)),
    };
  });
}

/**
 * Compute weekly proxy study hours from a completed task count.
 */
export function computeWeeklyStudyHours(completedCount: number): number {
  return Number((completedCount * TASK_PROXY_HOURS).toFixed(1)) || 0.0;
}
