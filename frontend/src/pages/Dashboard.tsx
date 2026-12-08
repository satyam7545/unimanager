import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Flame,
  Clock,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  BookOpen,
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  CalendarDays,
  Target,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '../features/auth/store/authStore';
import { GlassCard } from '@/components/GlassCard';
import { useUIStore } from '@/store/uiStore';

const EMPTY_DAYS = [
  { day: 'Mon', hrs: 0 },
  { day: 'Tue', hrs: 0 },
  { day: 'Wed', hrs: 0 },
  { day: 'Thu', hrs: 0 },
  { day: 'Fri', hrs: 0 },
  { day: 'Sat', hrs: 0 },
  { day: 'Sun', hrs: 0 },
];

interface BarChartProps {
  dailyStudyHours: { day: string; hrs: number }[];
}

const StudyBarChart: React.FC<BarChartProps> = React.memo(({ dailyStudyHours }) => {
  const bars = dailyStudyHours.length === 0 ? EMPTY_DAYS : dailyStudyHours;
  const maxHrs = dailyStudyHours.length === 0 ? 1 : Math.max(...dailyStudyHours.map((d) => d.hrs), 1);
  const todayDayName = new Date().toLocaleDateString('en-US', { weekday: 'short' });

  return (
    <div className="h-44 flex items-end justify-between gap-3 pt-4">
      {bars.map((bar) => {
        const isToday = bar.day === todayDayName;
        const heightPercent = `${Math.max(8, Math.round((bar.hrs / maxHrs) * 85))}%`;
        return (
          <div key={bar.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group cursor-default">
            <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-200 font-mono font-semibold tabular-nums">
              {bar.hrs}h
            </span>
            <div
              style={{ height: heightPercent }}
              className={`w-full rounded-t-lg transition-all duration-300 group-hover:brightness-125 ${
                isToday
                  ? 'bg-primary shadow-md shadow-primary/30 ring-1 ring-primary/40'
                  : 'bg-primary/35 group-hover:bg-primary/65'
              }`}
            />
            <span className={`text-xs font-semibold ${isToday ? 'text-primary' : 'text-muted-foreground'}`}>
              {bar.day}
            </span>
          </div>
        );
      })}
    </div>
  );
});

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { selectedSemester, setActiveSection, setFocusTask } = useUIStore();

  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'prioritized' | 'today' | 'deadlines'>('prioritized');

  const { data: summary, isLoading, error } = useQuery({
    queryKey: ['dashboardSummary', selectedSemester],
    queryFn: async () => {
      let url = '/dashboard';
      if (selectedSemester && selectedSemester !== 'all') {
        url += `?semester=${selectedSemester}`;
      }
      const res = await api.get(url);
      return res.data;
    },
    staleTime: 60000,
    refetchInterval: 120000,
    refetchOnWindowFocus: false,
  });

  // Reschedule mutation for overdue items
  const rescheduleMutation = useMutation({
    mutationFn: async ({ taskId, date }: { taskId: string; date: string }) => {
      return api.post(`/tasks/${taskId}/reschedule`, { date });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  // Optimistic complete task mutation
  const completeTaskMutation = useMutation({
    mutationFn: async (taskId: string) => {
      return api.put(`/tasks/${taskId}`, { status: 'DONE' });
    },
    onMutate: async (taskId: string) => {
      await queryClient.cancelQueries({ queryKey: ['dashboardSummary', selectedSemester] });
      const previousSummary = queryClient.getQueryData(['dashboardSummary', selectedSemester]);

      queryClient.setQueryData(['dashboardSummary', selectedSemester], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          todaysTasks: old.todaysTasks ? old.todaysTasks.filter((t: any) => t.id !== taskId) : [],
          prioritizedTasks: old.prioritizedTasks ? old.prioritizedTasks.filter((t: any) => t.id !== taskId) : [],
          productivityScore: Math.min(100, (old.productivityScore || 50) + 5),
        };
      });

      return { previousSummary };
    },
    onError: (_err, _taskId, context) => {
      if (context?.previousSummary) {
        queryClient.setQueryData(['dashboardSummary', selectedSemester], context.previousSummary);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardSummary'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-8 select-none">
        <div className="h-8 w-64 bg-white/5 rounded-xl animate-pulse" />
        <div className="h-32 bg-white/5 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-white/5 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center border border-red-500/20 bg-red-500/5 rounded-2xl">
        <h3 className="text-red-400 font-bold text-lg">Error loading your dashboard</h3>
        <p className="text-xs text-zinc-400 mt-1">Please ensure the UniManager backend is connected.</p>
      </div>
    );
  }

  const {
    studyStreak = 0,
    todaysTasks = [],
    prioritizedTasks = [],
    upcomingAssignments = [],
    upcomingExams = [],
    todaysClasses = [],
    whatToWorkOnNow = null,
    semesterHealth = [],
    workloadMetrics = null,
    overdueItems = [],
    studyHoursTrend = 0,
    dailyStudyHours = [],
    habitStats = [],
  } = summary || {};

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6 select-none pb-12">
      {/* 1. Daily Command Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              {getGreeting()}, {user?.name || 'Student'}
            </h2>
            <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-500 bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 rounded-full shadow-xs">
              <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{studyStreak}d streak</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {formattedDate} ·{' '}
            {todaysClasses.length > 0 ? `${todaysClasses.length} classes today` : 'No classes scheduled today'} ·{' '}
            {prioritizedTasks.length} action items
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setActiveSection('Planner');
              navigate('/planner');
            }}
            className="px-3 py-1.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-semibold text-secondary-foreground transition shadow-2xs"
          >
            Open Planner
          </button>
          <button
            onClick={() => {
              if (whatToWorkOnNow?.taskId) {
                setFocusTask({
                  id: whatToWorkOnNow.taskId,
                  title: whatToWorkOnNow.title,
                  subjectName: whatToWorkOnNow.subjectName,
                  subjectColor: whatToWorkOnNow.subjectColor,
                  subjectId: whatToWorkOnNow.subjectId,
                  estimatedMinutes: whatToWorkOnNow.recommendedMinutes,
                });
              } else if (prioritizedTasks[0]) {
                setFocusTask({
                  id: prioritizedTasks[0].id,
                  title: prioritizedTasks[0].title,
                  subjectName: prioritizedTasks[0].subject?.name,
                  subjectColor: prioritizedTasks[0].subject?.color,
                  subjectId: prioritizedTasks[0].subjectId,
                  estimatedMinutes: prioritizedTasks[0].estimatedMinutes || 25,
                });
              }
            }}
            className="px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 hover:brightness-110 active:scale-95 transition flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Focus Now</span>
          </button>
        </div>
      </div>

      {/* 2. Situational Overview Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-border bg-card/70 backdrop-blur-md shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Streak</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center">
              <Flame className="w-4 h-4 fill-amber-500/20" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-bold font-mono tracking-tight text-foreground">{studyStreak} <span className="text-xs font-sans font-medium text-muted-foreground">days</span></div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Consecutive study record</p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/70 backdrop-blur-md shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Priority Tasks</span>
            <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-bold font-mono tracking-tight text-foreground">{prioritizedTasks.length} <span className="text-xs font-sans font-medium text-muted-foreground">pending</span></div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Intelligent queue</p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/70 backdrop-blur-md shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Today's Classes</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-bold font-mono tracking-tight text-foreground">{todaysClasses.length} <span className="text-xs font-sans font-medium text-muted-foreground">scheduled</span></div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Academic sessions</p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card/70 backdrop-blur-md shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Next Exam</span>
            <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl font-bold font-mono tracking-tight text-foreground">
              {upcomingExams.length > 0 ? (
                upcomingExams[0].daysAway === 0 ? 'Today' : `${upcomingExams[0].daysAway}d away`
              ) : (
                'All clear'
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {upcomingExams.length > 0 ? upcomingExams[0].title : 'No upcoming exam alerts'}
            </p>
          </div>
        </div>
      </div>

      {/* 3. "WHAT SHOULD I WORK ON RIGHT NOW?" — Core Intelligence Card */}
      {whatToWorkOnNow && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-5 md:p-6 shadow-xl"
        >
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/20 border border-primary/30 text-primary flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-primary" />
                  What to work on right now
                </span>
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-semibold"
                  style={{
                    backgroundColor: `${whatToWorkOnNow.subjectColor}25`,
                    color: whatToWorkOnNow.subjectColor,
                  }}
                >
                  {whatToWorkOnNow.subjectName}
                </span>
                <span className="text-[11px] text-muted-foreground font-mono">
                  ⏱️ {whatToWorkOnNow.recommendedMinutes} min recommended
                </span>
              </div>

              <h3 className="text-xl md:text-2xl font-black text-foreground tracking-tight">
                {whatToWorkOnNow.title}
              </h3>

              <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
                {whatToWorkOnNow.reason}
              </p>
            </div>

            <div className="shrink-0 flex items-center gap-3">
              <button
                onClick={() => {
                  setFocusTask({
                    id: whatToWorkOnNow.taskId || whatToWorkOnNow.id,
                    title: whatToWorkOnNow.title,
                    subjectName: whatToWorkOnNow.subjectName,
                    subjectColor: whatToWorkOnNow.subjectColor,
                    subjectId: whatToWorkOnNow.subjectId,
                    estimatedMinutes: whatToWorkOnNow.recommendedMinutes,
                  });
                }}
                className="px-5 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-xs md:text-sm hover:brightness-110 active:scale-95 transition shadow-lg shadow-primary/20 flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Focus Session</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* 3. "LET'S RECOVER" — Overdue Reorganization Drawer */}
      {overdueItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 md:p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <RotateCcw className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  Let's Recover
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-medium">
                    {overdueItems.length} overdue
                  </span>
                </h4>
                <p className="text-[11px] text-zinc-400">
                  You fell slightly behind. Let's reorganize these items without the stress.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/5 space-y-2">
            {overdueItems.slice(0, 3).map((item: any) => {
              const tomorrow = new Date();
              tomorrow.setDate(tomorrow.getDate() + 1);

              return (
                <div key={item.id} className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-zinc-200 block truncate">{item.title}</span>
                    <span className="text-[10px] text-amber-400">
                      Overdue by {item.daysOverdue} day{item.daysOverdue > 1 ? 's' : ''} ({item.subjectName})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() =>
                        rescheduleMutation.mutate({
                          taskId: item.id,
                          date: tomorrow.toISOString(),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/80 text-secondary-foreground text-[10px] font-semibold border border-border transition shadow-2xs"
                    >
                      Reschedule Tomorrow
                    </button>
                    <button
                      onClick={() => completeTaskMutation.mutate(item.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 text-[10px] font-semibold border border-emerald-500/20 transition shadow-2xs"
                    >
                      Mark Done
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* 4. Semester Health Strip */}
      {semesterHealth.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-primary" />
              Semester Health
            </h4>
            <span className="text-[11px] text-muted-foreground">Subject progress & risks</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {semesterHealth.map((subj: any) => {
              const isExpanded = expandedSubjectId === subj.id;
              const statusColor =
                subj.status === 'HEALTHY'
                  ? 'text-emerald-500 bg-emerald-500/10 border-emerald-500/25'
                  : subj.status === 'NEEDS_ATTENTION'
                  ? 'text-amber-500 bg-amber-500/10 border-amber-500/25'
                  : 'text-rose-500 bg-rose-500/10 border-rose-500/25';

              const statusIcon =
                subj.status === 'HEALTHY' ? '🟢' : subj.status === 'NEEDS_ATTENTION' ? '🟡' : '🔴';

              return (
                <div
                  key={subj.id}
                  onClick={() => setExpandedSubjectId(isExpanded ? null : subj.id)}
                  className={`p-3.5 rounded-xl bg-card hover:bg-card/80 border cursor-pointer transition flex flex-col justify-between shadow-xs ${statusColor.includes('border') ? statusColor : 'border-border'}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: subj.color }} />
                      <span className="text-xs font-bold text-foreground truncate">{subj.name}</span>
                    </div>
                    <span className="text-xs">{statusIcon}</span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{subj.completionRate}% complete</span>
                    {subj.upcomingExamDays !== null && (
                      <span className="text-amber-500 font-semibold font-mono">
                        Exam in {subj.upcomingExamDays}d
                      </span>
                    )}
                  </div>

                  {/* Expanded Diagnostics */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-3 pt-2.5 border-t border-border space-y-1 text-[10px] text-muted-foreground"
                      >
                        {subj.reasons.map((r: string, idx: number) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <div className="w-1 h-1 rounded-full bg-muted-foreground" />
                            <span>{r}</span>
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Main Split: Daily Horizon (Left) & Workload / Habits (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Actionable Tasks & Horizon */}
        <div className="lg:col-span-2 space-y-6">
          <GlassCard hoverEffect={false} className="border-border">
            {/* Header Tabs */}
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-1.5 p-1 bg-secondary/50 rounded-xl border border-border">
                <button
                  onClick={() => setActiveTab('prioritized')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    activeTab === 'prioritized'
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Intelligent Priority
                </button>
                <button
                  onClick={() => setActiveTab('today')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    activeTab === 'today'
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Today ({todaysTasks.length})
                </button>
                <button
                  onClick={() => setActiveTab('deadlines')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    activeTab === 'deadlines'
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Deadlines ({upcomingAssignments.length})
                </button>
              </div>

              <button
                onClick={() => {
                  setActiveSection('Planner');
                  navigate('/planner');
                }}
                className="text-xs text-primary font-semibold hover:underline flex items-center gap-1"
              >
                <span>Full Board</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* List Content */}
            <div className="pt-4 divide-y divide-border space-y-3">
              {activeTab === 'prioritized' && (
                prioritizedTasks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No active tasks pending. Click '+' to capture new work.
                  </div>
                ) : (
                  prioritizedTasks.slice(0, 6).map((task: any) => (
                    <div
                      key={task.id}
                      className="pt-3 first:pt-0 flex items-start justify-between gap-3 group"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          onClick={() => completeTaskMutation.mutate(task.id)}
                          className="mt-0.5 w-4 h-4 rounded border border-muted hover:border-emerald-500 hover:bg-emerald-500/10 flex items-center justify-center transition shrink-0"
                        >
                          <CheckCircle2 className="w-3 h-3 text-transparent hover:text-emerald-500" />
                        </button>
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-foreground group-hover:text-primary transition block truncate">
                            {task.title}
                          </span>
                          <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                            {task.calculatedPriority && (
                              <span
                                className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                                  task.calculatedPriority === 'URGENT'
                                    ? 'bg-rose-500/20 text-rose-500'
                                    : task.calculatedPriority === 'HIGH'
                                    ? 'bg-amber-500/20 text-amber-500'
                                    : 'bg-secondary text-secondary-foreground'
                                }`}
                              >
                                {task.calculatedPriority}
                              </span>
                            )}
                            {task.subject && (
                              <span
                                className="px-1.5 py-0.2 rounded font-medium"
                                style={{
                                  backgroundColor: `${task.subject.color}20`,
                                  color: task.subject.color,
                                }}
                              >
                                {task.subject.name}
                              </span>
                            )}
                            <span className="text-muted-foreground">· {task.priorityReason}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() =>
                          setFocusTask({
                            id: task.id,
                            title: task.title,
                            subjectName: task.subject?.name,
                            subjectColor: task.subject?.color,
                            subjectId: task.subjectId,
                            estimatedMinutes: task.estimatedMinutes || 25,
                          })
                        }
                        className="opacity-0 group-hover:opacity-100 transition px-2.5 py-1 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold shrink-0 shadow-xs flex items-center gap-1.5"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Focus</span>
                      </button>
                    </div>
                  ))
                )
              )}

              {activeTab === 'today' && (
                todaysTasks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No tasks scheduled for today.
                  </div>
                ) : (
                  todaysTasks.map((task: any) => (
                    <div key={task.id} className="pt-3 first:pt-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-foreground block truncate">{task.title}</span>
                        <span className="text-[10px] text-muted-foreground">{task.timeSlot} · {task.priorityReason || 'Today'}</span>
                      </div>
                      <button
                        onClick={() =>
                          setFocusTask({
                            id: task.id,
                            title: task.title,
                            subjectName: task.subject?.name,
                            subjectColor: task.subject?.color,
                            subjectId: task.subjectId,
                            estimatedMinutes: task.estimatedMinutes || 25,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/80 text-xs font-medium text-secondary-foreground border border-border transition shadow-2xs"
                      >
                        Start
                      </button>
                    </div>
                  ))
                )
              )}

              {activeTab === 'deadlines' && (
                upcomingAssignments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No upcoming assignment deadlines.
                  </div>
                ) : (
                  upcomingAssignments.map((ass: any) => (
                    <div key={ass.id} className="pt-3 first:pt-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-foreground block truncate">{ass.title}</span>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                          {ass.subject && (
                            <span style={{ color: ass.subject.color }} className="font-semibold">
                              {ass.subject.name}
                            </span>
                          )}
                          <span className="text-muted-foreground">· {ass.priorityReason}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {new Date(ass.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  ))
                )
              )}
            </div>
          </GlassCard>

          {/* Study Progression Activity Chart */}
          <GlassCard hoverEffect={false} className="border-border">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-bold text-sm text-foreground">Study Progression</h3>
                <p className="text-[11px] text-muted-foreground">Weekly learning hours representation</p>
              </div>
              {studyHoursTrend >= 0 ? (
                <div className="flex items-center gap-1.5 text-xs text-emerald-500 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>+{studyHoursTrend}% vs last week</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-rose-500 font-semibold bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-full">
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>{studyHoursTrend}% vs last week</span>
                </div>
              )}
            </div>
            <StudyBarChart dailyStudyHours={dailyStudyHours} />
          </GlassCard>
        </div>

        {/* Right 1 Col: Workload Capacity, Upcoming Exams & Habits */}
        <div className="space-y-6">
          {/* Workload Capacity Meter */}
          {workloadMetrics && (
            <GlassCard hoverEffect={false} className="border-border">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  Weekly Workload
                </h4>
                <span className="text-xs font-mono font-bold text-foreground">
                  {workloadMetrics.totalHours}h / {workloadMetrics.capacityHours}h
                </span>
              </div>

              {/* Progress track */}
              <div className="w-full h-2 rounded-full bg-secondary overflow-hidden mb-2">
                <div
                  style={{ width: `${Math.min(100, workloadMetrics.loadPercentage)}%` }}
                  className={`h-full rounded-full transition-all duration-500 ${
                    workloadMetrics.isOverloaded
                      ? 'bg-rose-500'
                      : workloadMetrics.loadPercentage > 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed mb-3">
                {workloadMetrics.advice}
              </p>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border text-center text-[10px]">
                <div className="p-1.5 rounded-lg bg-secondary/50 border border-border">
                  <span className="text-muted-foreground block">Classes</span>
                  <span className="font-bold text-foreground">{workloadMetrics.classHours}h</span>
                </div>
                <div className="p-1.5 rounded-lg bg-secondary/50 border border-border">
                  <span className="text-muted-foreground block">Assignments</span>
                  <span className="font-bold text-foreground">{workloadMetrics.assignmentHours}h</span>
                </div>
                <div className="p-1.5 rounded-lg bg-secondary/50 border border-border">
                  <span className="text-muted-foreground block">Tasks</span>
                  <span className="font-bold text-foreground">{workloadMetrics.taskHours}h</span>
                </div>
              </div>
            </GlassCard>
          )}

          {/* Upcoming Exams Countdown */}
          {upcomingExams.length > 0 && (
            <GlassCard hoverEffect={false} className="border-border">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-amber-500" />
                  Upcoming Exams
                </h4>
                <button
                  onClick={() => {
                    setActiveSection('Calendar');
                    navigate('/calendar');
                  }}
                  className="text-[11px] text-primary hover:underline font-semibold"
                >
                  View Calendar
                </button>
              </div>

              <div className="space-y-2.5">
                {upcomingExams.map((exam: any) => (
                  <div
                    key={exam.id}
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between shadow-2xs"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-foreground block truncate">{exam.title}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {exam.subject?.name || 'Academic Exam'}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-black text-amber-500 block font-mono">
                        {exam.daysAway === 0 ? 'TODAY' : `${exam.daysAway}d`}
                      </span>
                      <span className="text-[9px] text-muted-foreground">remaining</span>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}

          {/* Habit Tracker */}
          <GlassCard hoverEffect={false} className="border-border">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Daily Habits
              </h4>
              <button
                onClick={() => {
                  setActiveSection('Habits');
                  navigate('/habits');
                }}
                className="text-[11px] text-primary hover:underline font-semibold"
              >
                Manage
              </button>
            </div>

            <div className="space-y-2">
              {habitStats.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No habits set yet. Track daily study routines!
                </div>
              ) : (
                habitStats.map((h: any) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg bg-secondary/50 border border-border flex items-center justify-between shadow-2xs"
                  >
                    <span className="text-xs font-semibold text-foreground">{h.name}</span>
                    <span className="text-[11px] font-mono text-primary font-bold">
                      {h.completions} / {h.target}
                    </span>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};
