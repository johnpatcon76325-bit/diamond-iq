import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Apple,
  ArrowLeft,
  Dumbbell,
  LogOut,
  MessageSquare,
  Scan,
  SplitSquareHorizontal,
  TrendingUp,
  User,
  Video,
} from 'lucide-react';
import type {
  AuthSession,
  BodyCompPlan,
  CoachProfile,
  CoachUpdate,
  DailyQuote,
  MetricReading,
  NutritionPlan,
  ProReference,
  ProgressPlan,
  StudentProfile,
  VideoClip,
  WorkoutPlan,
} from './types/domain';
import { formatLocalDateKey, getMorningQuoteForDate } from './data/quoteBank';
import { getDataService, type ProvisionStudentInput, type RegisterCoachInput } from './services/dataService';
import { requestFcmPushToken } from './services/firebaseClient';
import { evaluateProgressMilestones } from './progress/milestoneEngine';
import { AuthScreen } from './components/auth/AuthScreen';
import { CoachDashboard } from './components/coach/CoachDashboard';
import { MorningQuoteBanner } from './components/layout/MorningQuoteBanner';
import { ThemeToggle, type AppThemeMode } from './components/layout/ThemeToggle';
import { VideoStudioTab } from './components/video/VideoStudioTab';
import { DeepAnalysisTab } from './components/hologram/DeepAnalysisTab';
import { ProCompareTab } from './components/pro/ProCompareTab';
import { WorkoutsTab } from './components/tabs/WorkoutsTab';
import { NutritionTab } from './components/tabs/NutritionTab';
import { ProgressTab } from './components/progress/ProgressTab';
import { BodyCompositionTab } from './components/bodycomp/BodyCompositionTab';
import { UpdatesTab } from './components/tabs/UpdatesTab';
import { ProfileTab } from './components/tabs/ProfileTab';

type WorkspaceTab =
  | 'video'
  | 'deep-analysis'
  | 'pro-compare'
  | 'body-comp'
  | 'workouts'
  | 'nutrition'
  | 'progress'
  | 'updates'
  | 'profile';

const TAB_ITEMS: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'video', label: 'Video', icon: Video },
  { id: 'deep-analysis', label: 'Deep Analysis', icon: Activity },
  { id: 'pro-compare', label: 'Pro Compare', icon: SplitSquareHorizontal },
  { id: 'body-comp', label: 'Body Comp', icon: Scan },
  { id: 'workouts', label: 'Workouts', icon: Dumbbell },
  { id: 'nutrition', label: 'Nutrition', icon: Apple },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'updates', label: 'Updates', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function App() {
  const service = getDataService();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [coach, setCoach] = useState<CoachProfile | null>(null);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('video');
  const [theme, setTheme] = useState<AppThemeMode>(() => {
    try {
      const saved = localStorage.getItem('diamondiq_theme');
      if (saved === 'day' || saved === 'night') return saved;
    } catch {
      // ignore
    }
    return 'day';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('diamondiq_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Student-scoped live data
  const [videos, setVideos] = useState<VideoClip[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState<string>('');
  const [workoutPlan, setWorkoutPlan] = useState<WorkoutPlan | null>(null);
  const [nutritionPlan, setNutritionPlan] = useState<NutritionPlan | null>(null);
  const [progressPlan, setProgressPlan] = useState<ProgressPlan | null>(null);
  const [bodyCompPlan, setBodyCompPlan] = useState<BodyCompPlan | null>(null);
  const [updates, setUpdates] = useState<CoachUpdate[]>([]);
  const [dailyQuotes, setDailyQuotes] = useState<Record<string, DailyQuote>>({});
  const [proRefs, setProRefs] = useState<ProReference[]>([]);

  // Shared Video + Deep Analysis playback & S-Pen state
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(0.5);
  const [drawMode, setDrawMode] = useState(false);

  const loadWorkspaceForSession = useCallback(
    async (activeSession: AuthSession | null) => {
      if (!activeSession) {
        setCoach(null);
        setStudents([]);
        setSelectedStudentId(null);
        setLoading(false);
        return;
      }
      const [coachProf, roster, quotes, pros] = await Promise.all([
        service.getCoachProfile(activeSession.coachId),
        service.listStudents(),
        service.getDailyQuotes(activeSession.coachId),
        service.listProReferences(),
      ]);
      setCoach(coachProf);
      setStudents(roster);
      setDailyQuotes(quotes);
      setProRefs(pros);
      if (activeSession.role === 'student' && activeSession.studentId) {
        setSelectedStudentId(activeSession.studentId);
      } else {
        setSelectedStudentId(null);
      }
      setLoading(false);
    },
    [service]
  );

  const loadStudentData = useCallback(
    async (studentId: string) => {
      const [vids, wp, np, pp, bcp, upds] = await Promise.all([
        service.listVideos(studentId),
        service.getWorkoutPlan(studentId),
        service.getNutritionPlan(studentId),
        service.getProgressPlan(studentId),
        service.getBodyCompPlan(studentId),
        service.listUpdates(studentId),
      ]);
      setVideos(vids);
      setActiveVideoId((prev) => (prev && vids.some((v) => v.id === prev) ? prev : vids[0]?.id ?? null));
      setWorkoutPlan(wp);
      setNutritionPlan(np);
      setProgressPlan(pp);
      setBodyCompPlan(bcp);
      setUpdates(upds);
    },
    [service]
  );

  useEffect(() => {
    service.getSession().then((s) => {
      setSession(s);
      loadWorkspaceForSession(s);
    });
  }, [service, loadWorkspaceForSession]);

  useEffect(() => {
    if (!selectedStudentId) return;
    loadStudentData(selectedStudentId);
    const unsub = service.subscribeStudentData(selectedStudentId, () => {
      loadStudentData(selectedStudentId);
    });
    return unsub;
  }, [selectedStudentId, service, loadStudentData]);

  const activeVideo = videos.find((v) => v.id === activeVideoId) ?? videos[0] ?? null;

  useEffect(() => {
    if (!activeVideo) {
      setResolvedVideoUrl('');
      return;
    }
    service.getMediaUrl(activeVideo.videoUrl).then(setResolvedVideoUrl);
  }, [activeVideo?.id, activeVideo?.videoUrl, service]);

  const syncMilestonesAfterChange = async (
    studentId: string,
    nextWorkouts: WorkoutPlan,
    nextNutrition: NutritionPlan,
    nextProgress: ProgressPlan,
    latestPowerScore?: number
  ) => {
    const { updatedProgress, newlyUnlockedLabels, goalTierAdvanced } = evaluateProgressMilestones(
      nextProgress,
      nextWorkouts,
      nextNutrition,
      latestPowerScore
    );
    await service.saveProgressPlan(updatedProgress);
    setProgressPlan(updatedProgress);

    if (newlyUnlockedLabels.length > 0 || goalTierAdvanced) {
      const msg = goalTierAdvanced
        ? `🎉 Goal Tier Complete! Unlocked ${newlyUnlockedLabels.join(', ')} and advanced to Tier ${updatedProgress.currentGoal.tierNumber}!`
        : `🔥 Milestone Reached: ${newlyUnlockedLabels.join(', ')} filled on your Progress pie chart!`;
      await service.postUpdate({
        studentId,
        authorId: session?.uid ?? 'system',
        authorRole: session?.role ?? 'student',
        authorName: session?.role === 'coach' ? 'DiamondIQ Milestone Engine' : session?.displayName ?? 'Athlete',
        message: msg,
        category: 'milestone',
        readByStudent: session?.role === 'student',
      });
    }
  };

  // Auth handlers
  const handleSignIn = async (email: string, password: string) => {
    const s = await service.signIn(email, password);
    setSession(s);
    await loadWorkspaceForSession(s);
  };

  const handleRegisterCoach = async (input: RegisterCoachInput) => {
    const { session: s } = await service.registerCoach(input);
    setSession(s);
    await loadWorkspaceForSession(s);
    if (!service.isDemoMode) {
      const checkout = await service.createCheckoutSession(input.pricePlan ?? 'monthly');
      if (checkout.url) {
        window.location.href = checkout.url;
      }
    }
  };

  const handleSignOut = async () => {
    await service.signOut();
    setSession(null);
    setCoach(null);
    setStudents([]);
    setSelectedStudentId(null);
    setActiveTab('video');
    setVideos([]);
    setActiveVideoId(null);
    setResolvedVideoUrl('');
    setWorkoutPlan(null);
    setNutritionPlan(null);
    setProgressPlan(null);
    setBodyCompPlan(null);
    setUpdates([]);
    setDailyQuotes({});
    setProRefs([]);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setDrawMode(false);
  };

  const handleDemoSwitch = async (targetRole: 'coach' | 'student') => {
    if (!service.switchDemoRole) return;
    const s = await service.switchDemoRole(targetRole, selectedStudentId ?? students[0]?.id);
    setSession(s);
    await loadWorkspaceForSession(s);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050914] flex items-center justify-center text-cyan-300 font-bold">
        Loading DiamondIQ...
      </div>
    );
  }

  if (!session) {
    return (
      <>
        {theme === 'night' && <div className="night-red-ambiance" aria-hidden="true" />}
        <AuthScreen
          isDemoMode={service.isDemoMode}
          theme={theme}
          onChangeTheme={setTheme}
          onSignIn={handleSignIn}
          onRegisterCoach={handleRegisterCoach}
        />
      </>
    );
  }

  const isCoach = session.role === 'coach';
  const activeStudent = students.find((s) => s.id === selectedStudentId) ?? null;
  const todayQuote = getMorningQuoteForDate(formatLocalDateKey(), dailyQuotes);

  const handleProvisionStudent = async (input: ProvisionStudentInput) => {
    const res = await service.provisionStudent(input);
    const updatedRoster = await service.listStudents();
    setStudents(updatedRoster);
    return res;
  };

  const handleSaveVideo = async (clip: VideoClip, blob?: Blob) => {
    if (!activeStudent) return;
    const saved = await service.saveVideo(activeStudent.id, clip, blob);
    setActiveVideoId(saved.id);
    await loadStudentData(activeStudent.id);
  };

  const handleDeleteVideo = async (videoId: string) => {
    if (!activeStudent) return;
    await service.deleteVideo(activeStudent.id, videoId);
    if (activeVideoId === videoId) {
      setIsPlaying(false);
      setCurrentTimeSec(0);
    }
    await loadStudentData(activeStudent.id);
  };

  const handleAnalysisCompleted = async (clip: VideoClip) => {
    if (!activeStudent) return;
    await service.saveVideo(activeStudent.id, clip);
    if (clip.report) {
      // Only coaches write latestPowerScore/Tier on the student doc under strict Firestore rules
      if (isCoach) {
        await service.updateStudentProfile(activeStudent.id, {
          latestPowerScore: clip.report.overallScore,
          latestPowerTier: clip.report.overallTier,
        });
        setStudents(await service.listStudents());
      }
      if (workoutPlan && nutritionPlan && progressPlan) {
        const nextProg: ProgressPlan = {
          ...progressPlan,
          metricHistory: [
            ...progressPlan.metricHistory,
            {
              id: `an-${Date.now()}`,
              date: formatLocalDateKey(),
              powerTransferScore: clip.report.overallScore,
              source: 'deep_analysis',
              note: clip.title,
            },
          ],
        };
        await syncMilestonesAfterChange(
          activeStudent.id,
          workoutPlan,
          nutritionPlan,
          nextProg,
          clip.report.overallScore
        );
      }
    }
    await loadStudentData(activeStudent.id);
  };

  const handleSaveWorkout = async (plan: WorkoutPlan) => {
    if (!activeStudent) return;
    const saved = await service.saveWorkoutPlan(plan);
    setWorkoutPlan(saved);
    if (nutritionPlan && progressPlan) {
      await syncMilestonesAfterChange(activeStudent.id, saved, nutritionPlan, progressPlan);
    }
  };

  const handleSaveNutrition = async (plan: NutritionPlan) => {
    if (!activeStudent) return;
    const saved = isCoach
      ? await service.saveNutritionPlan(plan)
      : await service.updateNutritionCheckoffs(activeStudent.id, plan.dailyCheckoffs);
    setNutritionPlan(saved);
    if (workoutPlan && progressPlan) {
      await syncMilestonesAfterChange(activeStudent.id, workoutPlan, saved, progressPlan);
    }
  };

  const handleLogMetric = async (
    reading: Omit<MetricReading, 'id'>,
    baselinePatch?: Partial<ProgressPlan['baseline']>
  ) => {
    if (!activeStudent || !progressPlan || !workoutPlan || !nutritionPlan) return;
    const nextProgress: ProgressPlan = {
      ...progressPlan,
      baseline: baselinePatch ? { ...progressPlan.baseline, ...baselinePatch } : progressPlan.baseline,
      metricHistory: [...progressPlan.metricHistory, { ...reading, id: `m-${Date.now()}` }],
    };
    await syncMilestonesAfterChange(activeStudent.id, workoutPlan, nutritionPlan, nextProgress);
  };

  const handleEnablePush = async (enabled: boolean): Promise<boolean> => {
    if (!activeStudent) return false;
    if (!enabled) {
      await service.saveFcmToken(activeStudent.id, '', false);
      setStudents(await service.listStudents());
      return true;
    }
    const fcmToken = await requestFcmPushToken();
    if (!fcmToken && !service.isDemoMode) {
      return false;
    }
    await service.saveFcmToken(activeStudent.id, fcmToken ?? 'demo-web-push-token', true);
    setStudents(await service.listStudents());
    return true;
  };

  const handleOpenDeepAnalysis = () => {
    setDrawMode(true);
    setActiveTab('deep-analysis');
  };

  return (
    <div className="app-shell min-h-screen bg-[#050914] text-slate-100 flex flex-col">
      {theme === 'night' && <div className="night-red-ambiance" aria-hidden="true" />}
      {/* Persistent Top Header */}
      <header className="app-header sticky top-0 z-40 bg-[#050914]/92 backdrop-blur-md border-b border-cyan-500/20 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isCoach && activeStudent && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentId(null);
                  setIsPlaying(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-bold text-cyan-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Roster
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                <Activity className="w-4 h-4 text-cyan-300" />
              </div>
              <div>
                <div className="text-sm font-black tracking-tight text-white">
                  Diamond<span className="text-cyan-400">IQ</span>
                  {activeStudent && (
                    <span className="ml-2 font-semibold text-slate-300">· {activeStudent.name}</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">
                  {coach?.academyName ?? 'Baseball Analytics Lab'} · {session.role.toUpperCase()}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle theme={theme} onChangeTheme={setTheme} />
            {service.isDemoMode && (
              <button
                type="button"
                onClick={() => handleDemoSwitch(isCoach ? 'student' : 'coach')}
                className="rounded-xl bg-amber-400/15 border border-amber-400/40 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
              >
                Preview {isCoach ? 'Student View' : 'Coach View'}
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-5">
        {/* Coach Roster Dashboard */}
        {isCoach && !activeStudent && coach && (
          <CoachDashboard
            coach={coach}
            students={students}
            dailyQuotes={dailyQuotes}
            onSelectStudent={(stu, initialTab) => {
              setSelectedStudentId(stu.id);
              setActiveTab(initialTab ?? 'video');
              setCurrentTimeSec(0);
              setIsPlaying(false);
            }}
            onProvisionStudent={handleProvisionStudent}
            onSaveDailyQuote={async (q) => {
              await service.saveDailyQuote(q);
              setDailyQuotes(await service.getDailyQuotes(coach.coachId));
            }}
            onUpdateSendHour={async (hour) => {
              const updated = await service.updateCoachProfile({ defaultQuoteSendHour: hour });
              setCoach(updated);
            }}
            onActivateBilling={async (plan) => {
              const res = await service.createCheckoutSession(plan);
              if (res.activatedLocally) {
                setCoach(await service.getCoachProfile(coach.coachId));
              } else if (res.url) {
                window.location.href = res.url;
              }
            }}
            onOpenBillingPortal={async () => {
              const res = await service.createBillingPortalSession();
              if (!res.managedLocally && res.url) {
                window.location.href = res.url;
              }
            }}
          />
        )}

        {/* Unified Student Tabbed Workspace */}
        {activeStudent && (
          <div className="space-y-4">
            {/* Morning Motivational Quote Banner */}
            <MorningQuoteBanner
              quote={todayQuote}
              pushEnabled={activeStudent.pushEnabled}
              isStudent={!isCoach}
              onEnablePush={() => handleEnablePush(true)}
            />

            {/* Clean Unified Tab Bar ("All under tabs") */}
            <div
              role="tablist"
              aria-label="Student coaching tabs"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            >
              {TAB_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                const unreadBadge =
                  id === 'updates' ? updates.filter((u) => !u.readByStudent).length : 0;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      if (id === 'deep-analysis') {
                        setDrawMode(true);
                      }
                      if (id === 'updates' && !isCoach) {
                        service.markUpdatesRead(activeStudent.id);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap border transition ${
                      active
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg shadow-cyan-500/20'
                        : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                    {unreadBadge > 0 && (
                      <span className="ml-1 rounded-full bg-rose-500 text-white text-[10px] px-1.5 py-0.2">
                        {unreadBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Tab Panel */}
            {activeTab === 'video' && (
              <VideoStudioTab
                key={activeStudent.id}
                student={activeStudent}
                videos={videos}
                activeVideo={activeVideo}
                isCoach={isCoach}
                resolvedVideoUrl={resolvedVideoUrl}
                currentTimeSec={currentTimeSec}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                drawMode={drawMode}
                onSelectVideo={(v) => {
                  setActiveVideoId(v.id);
                  setCurrentTimeSec(0);
                  setIsPlaying(false);
                }}
                onSaveVideo={handleSaveVideo}
                onDeleteVideo={handleDeleteVideo}
                onSaveAudioBlob={(k, b) => service.saveAudioBlob(activeStudent.id, k, b)}
                onResolveMediaUrl={(u) => service.getMediaUrl(u)}
                onTimeChange={setCurrentTimeSec}
                onPlayingChange={setIsPlaying}
                onPlaybackRateChange={setPlaybackRate}
                onToggleDraw={() => setDrawMode((d) => !d)}
                onSwitchToDeepAnalysis={handleOpenDeepAnalysis}
                onAnalysisCompleted={handleAnalysisCompleted}
              />
            )}

            {activeTab === 'deep-analysis' && (
              <DeepAnalysisTab
                key={activeStudent.id}
                video={activeVideo}
                videos={videos}
                resolvedVideoUrl={resolvedVideoUrl}
                currentTimeSec={currentTimeSec}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                drawMode={drawMode}
                isCoach={isCoach}
                onSelectVideo={(v) => {
                  setActiveVideoId(v.id);
                  setCurrentTimeSec(0);
                  setIsPlaying(false);
                }}
                onSaveVideo={handleSaveVideo}
                onDeleteVideo={handleDeleteVideo}
                onSaveAudioBlob={(k, b) => service.saveAudioBlob(activeStudent.id, k, b)}
                onResolveMediaUrl={(u) => service.getMediaUrl(u)}
                onTimeChange={setCurrentTimeSec}
                onPlayingChange={setIsPlaying}
                onPlaybackRateChange={setPlaybackRate}
                onToggleDraw={() => setDrawMode((d) => !d)}
                onSwitchToVideo={() => setActiveTab('video')}
              />
            )}

            {activeTab === 'pro-compare' && (
              <ProCompareTab
                key={activeStudent.id}
                student={activeStudent}
                video={activeVideo}
                resolvedStudentVideoUrl={resolvedVideoUrl}
                customProRefs={proRefs}
                isCoach={isCoach}
                onSaveProReference={async (ref, blob) => {
                  await service.saveProReference(ref, blob);
                  setProRefs(await service.listProReferences());
                }}
                onDeleteProReference={async (refId) => {
                  await service.deleteProReference(refId);
                  setProRefs(await service.listProReferences());
                }}
                onResolveMediaUrl={(u) => service.getMediaUrl(u)}
                onSaveStudentVideo={handleSaveVideo}
              />
            )}

            {activeTab === 'body-comp' && bodyCompPlan && (
              <BodyCompositionTab
                key={activeStudent.id}
                student={activeStudent}
                plan={bodyCompPlan}
                isCoach={isCoach}
                onSavePlan={async (nextPlan) => {
                  const saved = await service.saveBodyCompPlan(nextPlan);
                  setBodyCompPlan(saved);
                  if (isCoach) {
                    await service.updateStudentProfile(activeStudent.id, {
                      height: saved.height,
                      weightLbs: saved.weightLbs,
                    });
                    setStudents(await service.listStudents());
                  }
                }}
              />
            )}

            {activeTab === 'workouts' && workoutPlan && (
              <WorkoutsTab
                key={activeStudent.id}
                plan={workoutPlan}
                isCoach={isCoach}
                onSavePlan={handleSaveWorkout}
              />
            )}

            {activeTab === 'nutrition' && nutritionPlan && (
              <NutritionTab
                key={activeStudent.id}
                plan={nutritionPlan}
                isCoach={isCoach}
                studentWeightLbs={activeStudent.weightLbs}
                onSavePlan={handleSaveNutrition}
              />
            )}

            {activeTab === 'progress' && progressPlan && (
              <ProgressTab
                key={activeStudent.id}
                student={activeStudent}
                progress={progressPlan}
                isCoach={isCoach}
                onLogMetric={handleLogMetric}
              />
            )}

            {activeTab === 'updates' && (
              <UpdatesTab
                key={activeStudent.id}
                updates={updates}
                isCoach={isCoach}
                onPostUpdate={async (msg) => {
                  await service.postUpdate({
                    studentId: activeStudent.id,
                    authorId: session.uid,
                    authorRole: session.role,
                    authorName: session.displayName,
                    message: msg,
                    category: 'daily_note',
                    readByStudent: !isCoach,
                  });
                  setUpdates(await service.listUpdates(activeStudent.id));
                }}
                onOpenLinkedVideo={(vidId) => {
                  setActiveVideoId(vidId);
                  setActiveTab('deep-analysis');
                }}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileTab
                key={activeStudent.id}
                student={activeStudent}
                isStudentSelf={!isCoach}
                onUpdateProfile={async (patch) => {
                  await service.updateStudentProfile(activeStudent.id, patch);
                  setStudents(await service.listStudents());
                }}
                onUpdatePassword={(pass) => service.updateStudentPassword(pass)}
                onTogglePush={async (en) => {
                  await handleEnablePush(en);
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
