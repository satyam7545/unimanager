import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  ClipboardList,
  CalendarDays,
  CalendarRange,
  FolderGit2,
  Flame,
  BarChart3,
  Sparkles,
  User,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Bell,
  Search,
  Check,
  Trash2,
  Clock,
  AlertTriangle,
  Info,
  Plus,
  Keyboard,
  Sun,
  Moon
} from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/features/auth/store/authStore';
import { authService } from '@/features/auth/services/auth.service';
import { api } from '@/services/api';
import { FocusModal } from '@/components/FocusModal';
import { CommandPalette } from '@/components/CommandPalette';
import { QuickCaptureModal } from '@/components/QuickCaptureModal';
import { KeyboardShortcutsModal } from '@/components/KeyboardShortcutsModal';
import { PdfViewerModal } from '@/components/PdfViewerModal';
import { playNotificationChime } from '@/utils/audio';

export interface NavSection {
  title: string;
  items: {
    name: string;
    path: string;
    icon: any;
  }[];
}

export const navSections: NavSection[] = [
  {
    title: 'Workspace',
    items: [
      { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { name: 'Planner', path: '/planner', icon: CalendarRange },
      { name: 'Calendar', path: '/calendar', icon: CalendarDays },
    ],
  },
  {
    title: 'Academics',
    items: [
      { name: 'Subjects', path: '/subjects', icon: BookOpen },
      { name: 'Notes', path: '/notes', icon: FileText },
      { name: 'Assignments', path: '/assignments', icon: ClipboardList },
      { name: 'Projects', path: '/projects', icon: FolderGit2 },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { name: 'AI Assistant', path: '/ai', icon: Sparkles },
      { name: 'Habits', path: '/habits', icon: Flame },
      { name: 'Analytics', path: '/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Account',
    items: [
      { name: 'Profile', path: '/profile', icon: User },
      { name: 'Settings', path: '/settings', icon: Settings },
    ],
  },
];

export const menuItems = navSections.flatMap((s) => s.items);

// Pure time formatting helper — no dependency on component state
const formatRelativeTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

// Pure notification icon resolver
const getNotificationIcon = (title: string) => {
  const lower = title.toLowerCase();
  if (lower.includes('assignment')) return <ClipboardList className="w-4 h-4 text-sky-400" />;
  if (lower.includes('exam')) return <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />;
  if (lower.includes('habit')) return <Flame className="w-4 h-4 text-orange-500 fill-orange-500/25" />;
  return <Info className="w-4 h-4 text-primary" />;
};
interface AppNotification {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const {
    sidebarOpen,
    activeSection,
    toggleSidebar,
    setActiveSection,
    selectedSemester,
    setSelectedSemester,
    setQuickActionTrigger,
    setCommandPaletteOpen,
    quickCaptureOpen,
    setQuickCaptureOpen,
    toggleQuickCapture,
    theme,
    setTheme,
  } = useUIStore();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const isDesktop = typeof window !== 'undefined' && !!(window as any).electronAPI?.isElectron;

  // Synchronize activeSection with current URL route
  useEffect(() => {
    const currentItem = menuItems.find(
      (item) => location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path))
    );
    if (currentItem && activeSection !== currentItem.name) {
      setActiveSection(currentItem.name);
    }
  }, [location.pathname]);

  // Quick actions reference setActiveSection & navigate
  const quickActions = [
    {
      label: 'Quick Capture',
      icon: Plus,
      color: 'bg-primary/20 hover:bg-primary/30 border-primary/30 text-primary-foreground',
      onClick: () => { setQuickCaptureOpen(true); setFabOpen(false); }
    },
    {
      label: 'New Note',
      icon: FileText,
      color: 'bg-primary/20 hover:bg-primary/30 border-primary/30 text-primary-foreground',
      onClick: () => { navigate('/notes'); setActiveSection('Notes'); setQuickActionTrigger('note'); setFabOpen(false); }
    },
    {
      label: 'New Task',
      icon: ClipboardList,
      color: 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/30 text-amber-400',
      onClick: () => { navigate('/planner'); setActiveSection('Planner'); setQuickActionTrigger('task'); setFabOpen(false); }
    },
    {
      label: 'New Assignment',
      icon: CalendarRange,
      color: 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-500/30 text-sky-400',
      onClick: () => { navigate('/assignments'); setActiveSection('Assignments'); setQuickActionTrigger('assignment'); setFabOpen(false); }
    },
    {
      label: 'Add Event',
      icon: CalendarDays,
      color: 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/30 text-emerald-400',
      onClick: () => { navigate('/calendar'); setActiveSection('Calendar'); setQuickActionTrigger('event'); setFabOpen(false); }
    },
    {
      label: 'Ask Assistant',
      icon: Sparkles,
      color: 'bg-violet-500/20 hover:bg-violet-500/30 border-violet-500/30 text-violet-400',
      onClick: () => { navigate('/ai'); setActiveSection('AI Assistant'); setFabOpen(false); }
    }
  ];

  // Initialize selectedSemester to user's semester if available on first load
  useEffect(() => {
    if (user?.semester && selectedSemester === 'all') {
      setSelectedSemester(user.semester);
    }
  }, [user]);

  const queryClient = useQueryClient();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [prevNotificationIds, setPrevNotificationIds] = useState<string[]>([]);

  // Search state & query logic
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle keyboard shortcuts: Alt+N / Ctrl+Q for quick capture, Ctrl+K for search, Alt+Arrows for nav, Escape to close, [ to toggle sidebar, ? for shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Alt+LeftArrow -> History Back, Alt+RightArrow -> History Forward
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        navigate(-1);
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        navigate(1);
        return;
      }
      // Alt+N or Ctrl+Q — toggle quick capture modal
      if ((e.altKey && (e.key === 'n' || e.key === 'N')) || ((e.ctrlKey || e.metaKey) && (e.key === 'q' || e.key === 'Q'))) {
        e.preventDefault();
        toggleQuickCapture();
        return;
      }
      // Ctrl+K — open/close search palette
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      // Escape — close search, FAB, quick capture, notifications, or shortcuts modal
      if (e.key === 'Escape') {
        if (searchOpen) { setSearchOpen(false); setSearchQuery(''); }
        if (fabOpen) setFabOpen(false);
        if (quickCaptureOpen) setQuickCaptureOpen(false);
        if (shortcutsModalOpen) setShortcutsModalOpen(false);
        return;
      }
      // [ key — toggle sidebar (only when not focused on an input)
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === '[' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        toggleSidebar();
        return;
      }
      // ? key — toggle shortcuts cheatsheet (only when not focused on an input)
      if (e.key === '?' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen, fabOpen, quickCaptureOpen, shortcutsModalOpen, toggleSidebar, toggleQuickCapture, setCommandPaletteOpen, setQuickCaptureOpen, navigate]);

  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ['globalSearch', debouncedQuery],
    queryFn: async () => {
      if (!debouncedQuery.trim()) return null;
      const res = await api.get(`/search?q=${encodeURIComponent(debouncedQuery)}`);
      return res.data;
    },
    enabled: debouncedQuery.trim().length > 0,
  });

  // Fetch notifications log
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get('/notifications');
      return res.data?.notifications || [];
    },
    refetchInterval: 30000, // Poll every 30s for assignments / habits / exam alerts
    enabled: !!user, // Only fetch when logged in
  });

  const unreadCount = notifications.filter((n: AppNotification) => !n.isRead).length;

  // Sound and push alerts triggers
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;

    const isSoundEnabled = localStorage.getItem('sound_enabled') !== 'false';
    const isPushEnabled = localStorage.getItem('push_enabled') === 'true';

    // Populate initially on first load, so we only alert for new items that arise during session
    if (prevNotificationIds.length === 0) {
      setPrevNotificationIds(notifications.map((n: AppNotification) => n.id));
      return;
    }

    // Identify new unread notifications
    const newUnread = notifications.filter(
      (n: AppNotification) => !n.isRead && !prevNotificationIds.includes(n.id)
    );

    if (newUnread.length > 0) {
      // Add new IDs to state to prevent re-alerting
      setPrevNotificationIds((prev) => [...prev, ...newUnread.map((n: AppNotification) => n.id)]);

      // Play audio chime using singleton AudioContext
      if (isSoundEnabled) {
        playNotificationChime(587.33, 0.35, 'sine');
      }

      // Trigger standard browser push
      if (isPushEnabled && 'Notification' in window && Notification.permission === 'granted') {
        newUnread.forEach((n: AppNotification) => {
          new Notification(n.title, {
            body: n.message,
            icon: '/icon-192.png',
          });
        });
      }
    } else {
      // Synchronize list if items are read or deleted
      const allIds = notifications.map((n: AppNotification) => n.id);
      const needsSync = allIds.some((id: string) => !prevNotificationIds.includes(id)) || 
                        prevNotificationIds.some((id) => !allIds.includes(id));
      if (needsSync) {
        setPrevNotificationIds(allIds);
      }
    }
  }, [notifications, prevNotificationIds]);

  // Mutations
  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.patch(`/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      return api.patch('/notifications/read-all');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/notifications/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // Handle clicking outside to dismiss dropdown drawer
  useEffect(() => {
    if (!notificationsOpen) return;
    const handleClose = () => setNotificationsOpen(false);
    document.addEventListener('click', handleClose);
    return () => document.removeEventListener('click', handleClose);
  }, [notificationsOpen]);


  const handleLogout = async () => {
    await authService.logout();
  };

  return (
    <div className="min-h-screen flex text-foreground bg-background selection:bg-primary/20 relative overflow-hidden">
      {/* Background ambient light blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[55%] h-[55%] rounded-full bg-primary/12 blur-[130px] animate-blob-slow" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[65%] h-[65%] rounded-full bg-sky-500/10 blur-[140px] animate-blob-slower" />
        <div className="absolute top-[25%] right-[15%] w-[45%] h-[45%] rounded-full bg-cyan-500/8 blur-[110px] animate-blob-slowest" />
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-white/5 bg-black/45 backdrop-blur-xl transition-[width] duration-300 relative z-10 ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        {/* Brand / Logo */}
        <div className="h-16 flex items-center px-6 border-b border-white/5">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-primary to-sky-400 flex items-center justify-center shadow-lg shadow-primary/20 shrink-0">
              <span className="font-extrabold text-white text-sm">UM</span>
            </div>
            <AnimatePresence>
              {sidebarOpen && (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="font-bold text-lg bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent truncate shrink-0"
                >
                  UniManager
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Study Streak Display */}
        {sidebarOpen && user && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="m-4 p-3 rounded-lg border border-white/5 bg-white/[0.02] flex items-center gap-3 overflow-hidden shrink-0"
          >
            <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-500 shadow-inner">
              <Flame className="w-4 h-4 fill-orange-500" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-muted-foreground leading-none">Study Streak</span>
              <span className="font-bold text-sm text-orange-500">{user.studyStreak || 0} Days Active</span>
            </div>
          </motion.div>
        )}

        {/* Grouped Nav Links */}
        <nav className="flex-1 px-3 py-3 space-y-3.5 overflow-y-auto select-none custom-scrollbar">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              {sidebarOpen && (
                <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-zinc-500">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));

                return (
                  <button
                    key={item.name}
                    onClick={() => {
                      setActiveSection(item.name);
                      navigate(item.path);
                    }}
                    title={!sidebarOpen ? item.name : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all group relative active:scale-[0.98] ${
                      isActive
                        ? 'text-white bg-primary/15 shadow-sm border border-primary/25 font-semibold'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="sidebar-active-indicator"
                        className="absolute left-0 w-1 h-3/5 bg-primary rounded-r-full shadow-sm shadow-primary"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? 'text-primary' : 'text-zinc-400 group-hover:text-zinc-200'
                      }`}
                    />
                    {sidebarOpen && <span className="truncate">{item.name}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-white/5 shrink-0 bg-black/20">
          <div className="flex items-center justify-between gap-2 overflow-hidden">
            {sidebarOpen && user && (
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary/30 to-violet-500/10 flex items-center justify-center border border-white/10 shrink-0 font-semibold text-sm text-white">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white truncate">{user.name}</span>
                  <span className="text-xs text-zinc-500 truncate">{user.email}</span>
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-red-500/10 text-zinc-500 hover:text-red-400 rounded-lg transition-colors shrink-0"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sidebar Collapse Toggle Handle */}
        <button
          onClick={toggleSidebar}
          className="absolute -right-3 top-16 w-6 h-6 rounded-full bg-zinc-950 border border-white/10 flex items-center justify-center hover:bg-zinc-900 text-zinc-400 hover:text-white transition-colors shadow-lg z-50 shrink-0"
        >
          {sidebarOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      </aside>

      {/* Mobile Top Navigation + Bottom Navigation Bar */}
      <div className="flex-1 flex flex-col min-w-0 relative pb-16 md:pb-0 z-10">
        {/* Top Header */}
        <header className={`h-14 border-b border-white/5 bg-black/30 backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 z-40 shrink-0 app-drag-region ${
          isDesktop ? 'pr-36' : ''
        }`}>
          <div className="flex items-center gap-3 app-no-drag">
            {/* Desktop Navigation Back / Forward Buttons */}
            <div className="hidden sm:flex items-center gap-1 mr-1">
              <button
                onClick={() => navigate(-1)}
                className="w-7 h-7 rounded-lg border border-white/5 bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 hover:text-white flex items-center justify-center transition-all active:scale-95"
                title="Go Back (Alt + ←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate(1)}
                className="w-7 h-7 rounded-lg border border-white/5 bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 hover:text-white flex items-center justify-center transition-all active:scale-95"
                title="Go Forward (Alt + →)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-zinc-400 hover:text-white hover:bg-white/[0.02] rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base md:text-lg font-extrabold bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent truncate">
              {activeSection}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 app-no-drag">
            {/* Global Search & Command Palette (Raycast / Linear style) */}
            <button
              onClick={() => setCommandPaletteOpen(true)}
              className="h-8 px-3 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/20 text-zinc-400 hover:text-white flex items-center gap-2.5 transition-all text-xs"
              title="Global Search & Commands (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-zinc-400" />
              <span className="hidden sm:inline text-zinc-400">Search commands...</span>
              <kbd className="hidden sm:inline text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-zinc-300 font-mono">⌘K</kbd>
            </button>

            {/* Quick Capture Button */}
            <button
              onClick={() => toggleQuickCapture()}
              className="h-8 px-2.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary-200 flex items-center gap-1.5 transition-all text-xs font-semibold"
              title="Quick Capture (Alt+N)"
            >
              <Plus className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">Capture</span>
              <kbd className="hidden md:inline text-[9px] bg-primary/20 px-1 py-0.5 rounded text-primary-200">Alt N</kbd>
            </button>

            {/* Global Semester Filter */}
            <div className="flex items-center gap-1.5 h-8 bg-white/[0.03] border border-white/10 hover:border-white/20 rounded-lg px-2 text-xs font-medium text-zinc-300 transition-all select-none">
              <label htmlFor="global-semester" className="text-[10px] uppercase font-bold text-zinc-500">Sem</label>
              <select
                id="global-semester"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                className="bg-transparent border-none text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded cursor-pointer font-semibold select-none"
              >
                <option value="all" className="bg-zinc-950 text-zinc-300">All</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)} className="bg-zinc-950 text-zinc-300">
                    Sem {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle Button */}
            <button
              onClick={() => {
                const nextTheme = theme === 'dark' ? 'light' : 'dark';
                setTheme(nextTheme);
              }}
              aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
              className="w-8 h-8 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center transition-all"
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-300 transition-transform hover:rotate-45" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-indigo-400 transition-transform hover:-rotate-12" aria-hidden="true" />
              )}
            </button>

            {/* Keyboard Shortcuts Trigger */}
            <button
              onClick={() => setShortcutsModalOpen(true)}
              aria-label="Keyboard Shortcuts"
              className="w-8 h-8 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-zinc-400 hover:text-white hidden md:flex items-center justify-center transition-all"
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {/* Notification Bell with Dropdown Drawer */}
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setNotificationsOpen(!notificationsOpen);
                }}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                aria-expanded={notificationsOpen}
                className={`p-2 rounded-lg transition-all relative ${
                  notificationsOpen
                    ? 'text-white bg-white/5 border border-white/10'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.02] border border-transparent'
                }`}
                title="Notifications"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-[9px] font-extrabold text-white tabular-nums flex items-center justify-center border border-zinc-950 shadow-lg shadow-primary/20">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
                    exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] } }}
                    onClick={(e) => e.stopPropagation()}
                    className="origin-top-right absolute right-0 mt-3 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-white/5 bg-zinc-950/95 backdrop-blur-xl shadow-2xl z-50 overflow-hidden overscroll-contain flex flex-col max-h-[450px]"
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between p-4 border-b border-white/5 bg-white/[0.01]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">Notifications</span>
                        {unreadCount > 0 && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-primary/10 border border-primary/20 text-primary">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={() => markAllReadMutation.mutate()}
                          disabled={markAllReadMutation.isPending}
                          className="text-[10px] font-semibold text-primary hover:text-primary/80 transition-colors disabled:opacity-50 flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>Mark all read</span>
                        </button>
                      )}
                    </div>

                    {/* Notification list */}
                    <div className="overflow-y-auto divide-y divide-white/5 flex-1 max-h-[350px] custom-scrollbar">
                      {notifications.length === 0 ? (
                        <div className="p-8 text-center flex flex-col items-center justify-center">
                          <div className="w-10 h-10 rounded-full bg-white/[0.02] border border-white/5 flex items-center justify-center text-zinc-500 mb-3">
                            <Bell className="w-5 h-5 text-zinc-600" />
                          </div>
                          <p className="text-xs font-semibold text-zinc-400">All caught up!</p>
                          <p className="text-[10px] text-zinc-600 mt-1 max-w-[200px] mx-auto">
                            No notifications yet. You will get alerts for assignments, exams, and habits here.
                          </p>
                        </div>
                      ) : (
                        notifications.map((n: AppNotification) => (
                          <div
                            key={n.id}
                            className={`p-3.5 flex gap-3 transition-colors relative group/item ${
                              !n.isRead ? 'bg-primary/[0.02]' : 'hover:bg-white/[0.01]'
                            }`}
                          >
                            {/* Unread indicator */}
                            {!n.isRead && (
                              <div className="absolute left-1.5 top-[22px] w-1.5 h-1.5 rounded-full bg-primary" />
                            )}

                            {/* Icon wrapper */}
                            <div className="w-7 h-7 rounded-lg border border-white/5 bg-white/[0.02] flex items-center justify-center shrink-0 mt-0.5">
                              {getNotificationIcon(n.title)}
                            </div>

                            {/* Text message details */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-white truncate pr-4">{n.title}</p>
                                <span className="text-[9px] text-zinc-500 font-medium shrink-0 flex items-center gap-1 mt-0.5">
                                  <Clock className="w-2.5 h-2.5" />
                                  {formatRelativeTime(n.createdAt)}
                                </span>
                              </div>
                              <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed break-words pr-2">
                                {n.message}
                              </p>

                              {/* Action items */}
                              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-white/[0.02] opacity-0 group-hover/item:opacity-100 transition-opacity">
                                {!n.isRead && (
                                  <button
                                    onClick={() => markReadMutation.mutate(n.id)}
                                    disabled={markReadMutation.isPending}
                                    className="text-[9px] font-bold text-zinc-400 hover:text-white flex items-center gap-1 transition-colors disabled:opacity-50"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Mark as read</span>
                                  </button>
                                )}
                                <button
                                  onClick={() => deleteMutation.mutate(n.id)}
                                  disabled={deleteMutation.isPending}
                                  className="text-[9px] font-bold text-zinc-500 hover:text-red-400 flex items-center gap-1 transition-colors disabled:opacity-50 ml-auto"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Dismiss</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mobile streak indicator */}
            {user && (
              <div className="md:hidden flex items-center gap-1.5 text-orange-500 bg-orange-500/10 px-2 py-1 rounded-full border border-orange-500/20 text-xs font-semibold">
                <Flame className="w-3.5 h-3.5 fill-orange-500" />
                <span>{user.studyStreak || 0}d</span>
              </div>
            )}
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto scroll-pt-16 p-4 pb-20 md:pb-8 md:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12, ease: 'easeInOut' }}
              className="max-w-7xl mx-auto h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Drawer Slide-over Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black z-50 md:hidden"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-72 bg-zinc-950 border-r border-white/5 z-50 flex flex-col p-6 md:hidden"
            >
              <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-primary to-violet-400 flex items-center justify-center shadow-lg">
                    <span className="font-extrabold text-white text-sm">UM</span>
                  </div>
                  <span className="font-bold text-white text-lg">UniManager</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-zinc-400 hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Links */}
              <nav className="flex-1 space-y-1 overflow-y-auto mb-4">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));

                  return (
                    <button
                      key={item.name}
                      onClick={() => {
                        setActiveSection(item.name);
                        navigate(item.path);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                        isActive
                          ? 'text-white bg-primary/15 border border-primary/20'
                          : 'text-zinc-400 hover:text-white hover:bg-white/[0.02]'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${isActive ? 'text-primary' : 'text-zinc-400'}`} />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Drawer Footer */}
              <div className="border-t border-white/5 pt-4">
                {user && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center border border-white/10 text-white font-semibold">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-white truncate">{user.name}</span>
                        <span className="text-xs text-zinc-500 truncate">{user.email}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        handleLogout();
                        setMobileMenuOpen(false);
                      }}
                      className="p-2 text-zinc-500 hover:text-red-400 rounded-lg transition-colors"
                    >
                      <LogOut className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Sticky Bottom Tab Bar (Quick Nav for Key features) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-zinc-950/70 backdrop-blur-xl border-t border-white/5 flex items-center justify-around px-4 z-40">
        {[
          { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
          { name: 'Notes', path: '/notes', icon: FileText },
          { name: 'Planner', path: '/planner', icon: CalendarRange },
          { name: 'AI Assistant', path: '/ai', icon: Sparkles },
          { name: 'Profile', path: '/profile', icon: User }
        ].map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));

          return (
            <button
              key={item.name}
              onClick={() => {
                setActiveSection(item.name);
                navigate(item.path);
              }}
              className={`flex flex-col items-center justify-center flex-1 py-1.5 gap-1 transition-colors ${
                isActive ? 'text-primary' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium leading-none">{item.name}</span>
            </button>
          );
        })}
      </div>

      {/* Global Command-Palette Search Modal */}
      <AnimatePresence>
        {searchOpen && (
          <>
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              className="fixed inset-0 bg-black/60 backdrop-blur-md z-[100]"
            />

            {/* Modal Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="fixed top-[15%] left-[5%] right-[5%] md:left-[25%] md:right-[25%] max-w-2xl bg-zinc-950/90 border border-white/10 rounded-2xl shadow-2xl z-[101] overflow-hidden flex flex-col max-h-[550px] backdrop-blur-xl"
            >
              {/* Input Header */}
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/5 bg-white/[0.01]">
                <Search className="w-5 h-5 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  aria-label="Search workspace"
                  placeholder="Search workspace (notes, tasks, assignments, projects)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-full bg-transparent border-0 text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded px-1 text-base sm:text-sm"
                />
                <button
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  aria-label="Close search"
                  className="p-1 text-zinc-500 hover:text-white rounded-lg transition-colors border border-white/5 bg-white/[0.02]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Search Results / Content area */}
              <div className="overflow-y-auto p-4 space-y-4 max-h-[400px] custom-scrollbar select-none">
                {searchLoading && (
                  <div className="py-12 text-center text-zinc-500 flex flex-col items-center justify-center gap-3">
                    <span className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs">Searching UniManager...</span>
                  </div>
                )}

                {!searchLoading && !debouncedQuery.trim() && (
                  <div className="py-12 text-center text-zinc-500">
                    <p className="text-xs font-semibold text-zinc-400">Search UniManager Workspace</p>
                    <p className="text-[10px] text-zinc-600 mt-1">Type keywords to search notes, tasks, assignments, and board projects.</p>
                  </div>
                )}

                {!searchLoading && debouncedQuery.trim() && searchResults && (
                  (() => {
                    const hasResults = Object.values(searchResults).some((arr: any) => arr.length > 0);
                    if (!hasResults) {
                      return (
                        <div className="py-12 text-center text-zinc-500">
                          <p className="text-xs font-semibold text-zinc-400">No results found</p>
                          <p className="text-[10px] text-zinc-600 mt-1">We couldn't find matches for "{debouncedQuery}" in your workspace.</p>
                        </div>
                      );
                    }

                    return (
                      <>
                        {/* Subjects Results */}
                        {searchResults.subjects?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Subjects</h4>
                            <div className="space-y-1.5">
                              {searchResults.subjects.map((subj: any) => (
                                <button
                                  key={subj.id}
                                  onClick={() => {
                                    localStorage.setItem('selectedSubjectId', subj.id);
                                    setActiveSection('Subjects');
                                    navigate('/subjects');
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                  }}
                                  className="w-full text-left p-2.5 rounded-lg border border-white/5 bg-white/[0.01] hover:bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300 hover:text-white transition-colors"
                                >
                                  <span className="font-semibold">{subj.name}</span>
                                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: subj.color }} />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Notes Results */}
                        {searchResults.notes?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Notes</h4>
                            <div className="space-y-1.5">
                              {searchResults.notes.map((note: any) => (
                                <button
                                  key={note.id}
                                  onClick={() => {
                                    localStorage.setItem('selectedNoteId', note.id);
                                    setActiveSection('Notes');
                                    navigate('/notes');
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                  }}
                                  className="w-full text-left p-2.5 rounded-lg border border-white/5 bg-white/[0.01] hover:bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300 hover:text-white transition-colors"
                                >
                                  <span className="font-semibold block truncate pr-4">{note.title}</span>
                                  <span className="text-[9px] text-zinc-500 font-semibold shrink-0 uppercase">📝 Open Notes</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tasks Results */}
                        {searchResults.tasks?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Tasks</h4>
                            <div className="space-y-1.5">
                              {searchResults.tasks.map((task: any) => (
                                <button
                                  key={task.id}
                                  onClick={() => {
                                    if (task.date) {
                                      localStorage.setItem('selectedTaskDate', task.date);
                                    }
                                    setActiveSection('Planner');
                                    navigate('/planner');
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                  }}
                                  className="w-full text-left p-2.5 rounded-lg border border-white/5 bg-white/[0.01] hover:bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300 hover:text-white transition-colors"
                                >
                                  <span className="font-semibold block truncate pr-4">{task.title}</span>
                                  <span className="text-[9px] bg-white/5 border border-white/10 px-1.5 py-0.5 rounded text-zinc-400 font-semibold shrink-0">{task.status}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Assignments Results */}
                        {searchResults.assignments?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Assignments</h4>
                            <div className="space-y-1.5">
                              {searchResults.assignments.map((asg: any) => (
                                <button
                                  key={asg.id}
                                  onClick={() => {
                                    localStorage.setItem('selectedAssignmentId', asg.id);
                                    setActiveSection('Assignments');
                                    navigate('/assignments');
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                  }}
                                  className="w-full text-left p-2.5 rounded-lg border border-white/5 bg-white/[0.01] hover:bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300 hover:text-white transition-colors"
                                >
                                  <span className="font-semibold block truncate pr-4">{asg.title}</span>
                                  <span className="text-[9px] text-zinc-500 font-semibold shrink-0">Due {new Date(asg.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Projects Results */}
                        {searchResults.projects?.length > 0 && (
                          <div>
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Projects</h4>
                            <div className="space-y-1.5">
                              {searchResults.projects.map((proj: any) => (
                                <button
                                  key={proj.id}
                                  onClick={() => {
                                    localStorage.setItem('selectedProjectId', proj.id);
                                    setActiveSection('Projects');
                                    navigate('/projects');
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                  }}
                                  className="w-full text-left p-2.5 rounded-lg border border-white/5 bg-white/[0.01] hover:bg-white/[0.02] flex items-center justify-between text-xs text-zinc-300 hover:text-white transition-colors"
                                >
                                  <span className="font-semibold block truncate pr-4">{proj.name}</span>
                                  <span className="text-[9px] text-zinc-500 font-semibold shrink-0">{proj.progress}% Done</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Floating Action Menu (Quick Hub) */}
      <div className="fixed bottom-20 right-6 md:bottom-8 md:right-8 z-40 flex flex-col items-end">
        {/* Expandable Hub */}
        <AnimatePresence>
          {fabOpen && (
            <>
              {/* Overlay backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                exit={{ opacity: 0 }}
                onClick={() => setFabOpen(false)}
                className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 pointer-events-auto"
              />

              {/* Menu Options Grid */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={{ type: 'spring', damping: 20, stiffness: 200 }}
                className="mb-4 bg-zinc-950/90 border border-white/10 p-3 rounded-2xl shadow-2xl z-40 w-48 space-y-2 backdrop-blur-xl pointer-events-auto"
              >
                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider px-2 py-1 select-none border-b border-white/5 pb-1.5 mb-1.5">
                  Quick Actions
                </div>
                {quickActions.map((action) => {
                  const ActionIcon = action.icon;
                  return (
                    <button
                      key={action.label}
                      onClick={action.onClick}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/[0.03] transition-all group"
                    >
                      <div className={`w-7 h-7 rounded-md border flex items-center justify-center p-1.5 transition-colors ${action.color}`}>
                        <ActionIcon className="w-3.5 h-3.5 transition-transform group-hover:scale-110" />
                      </div>
                      <span>{action.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Master FAB Trigger Button */}
        <motion.button
          onClick={() => setFabOpen(!fabOpen)}
          className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xl transition-all border z-40 active:scale-90 ${
            fabOpen
              ? 'bg-zinc-900 border-white/10 hover:bg-zinc-850 rotate-45'
              : 'bg-primary hover:bg-primary/95 border-primary/20 shadow-primary/20'
          }`}
          whileHover={{ scale: 1.05 }}
          layout
        >
          <Plus className="w-6 h-6 transition-transform duration-200" />
        </motion.button>
      </div>


      {/* Global Focus Mode, Command Palette & Shortcuts */}
      <FocusModal />
      <CommandPalette />
      <QuickCaptureModal />
      <KeyboardShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />
      <PdfViewerModal />
    </div>
  );
};
