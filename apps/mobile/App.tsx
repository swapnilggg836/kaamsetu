import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  DEFAULT_LOCALE,
  DESIGN_TOKENS,
  Locale,
  SUPPORTED_LOCALES,
  UserRole,
  WorkMode,
  getMessages,
} from '@kaamsetu/shared';
import { NetworkUnavailableError, mobileFetch } from './src/api/client';
import { JobCard, MobileJobCardItem } from './src/components/JobCard';
import { OfflineBanner } from './src/components/OfflineBanner';
import { PrivacyModal } from './src/components/PrivacyModal';
import {
  loadAccessToken,
  loadCachedJson,
  loadOfflineQueue,
  loadSavedLocale,
  loadSignupDraft,
  pushOfflineMutation,
  saveAccessToken,
  saveCachedJson,
  saveLocale,
  saveSignupDraft,
  syncOfflineQueue,
} from './src/storage/offlineStore';

interface CategoryItem {
  id: string;
  displayName: string;
  children: Array<{ id: string; displayName: string }>;
}

interface VillageItem {
  id: string;
  canonicalName: string;
  marathiName: string | null;
}

interface MobileApplicationItem {
  id: string;
  status: string;
  contactUnlocked: boolean;
  decisionNotePublic: string | null;
  job: {
    title: string;
    rateAmount: number;
    paymentUnit: string;
    business: { name: string };
  };
}

interface ApprovedContact {
  displayName: string;
  phone: string | null;
  telUri: string | null;
  whatsappUri: string | null;
}

interface NotificationItem {
  id: string;
  type: string;
  readAt: string | null;
}

export default function App() {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const t = getMessages(locale);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [authStep, setAuthStep] = useState<'MOBILE' | 'CONFIRM' | 'OTP' | 'CONFIRMED' | 'APP'>(
    'MOBILE',
  );
  const [activeTab, setActiveTab] = useState<'HOME' | 'SEARCH' | 'APPS' | 'INBOX' | 'PROFILE'>(
    'HOME',
  );

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [jobs, setJobs] = useState<MobileJobCardItem[]>([]);
  const [selectedJob, setSelectedJob] = useState<MobileJobCardItem | null>(null);
  const [myApps, setMyApps] = useState<MobileApplicationItem[]>([]);
  const [revealedContacts, setRevealedContacts] = useState<Record<string, ApprovedContact>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Search filters
  const [searchQ, setSearchQ] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedWorkMode, setSelectedWorkMode] = useState<string>('');

  // Worker profile state
  const [displayName, setDisplayName] = useState('');
  const [villageId, setVillageId] = useState('');
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [experienceLevel, setExperienceLevel] = useState<'FRESHER' | 'EXPERIENCED'>('FRESHER');
  const [availabilityStatus, setAvailabilityStatus] = useState<'AVAILABLE' | 'BUSY' | 'INACTIVE'>(
    'AVAILABLE',
  );

  // Offline, draft resume & accessibility state
  const [isOffline, setIsOffline] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const [voiceActiveHint, setVoiceActiveHint] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Restore saved locale, session, signup draft, and offline queue on startup
  useEffect(() => {
    void (async () => {
      const [savedLoc, savedToken, draft, queue] = await Promise.all([
        loadSavedLocale(),
        loadAccessToken(),
        loadSignupDraft(),
        loadOfflineQueue(),
      ]);
      setLocaleState(savedLoc);
      setPendingSyncCount(queue.length);
      if (savedToken) {
        setAccessToken(savedToken);
        setAuthStep('APP');
      } else if (draft && draft.mobile) {
        setMobile(draft.mobile);
        setDisplayName(draft.displayName);
        setVillageId(draft.villageId);
        setSkillIds(draft.skillIds);
        setStatusMsg(getMessages(savedLoc).onboarding.resumedDraftNotice);
      }
    })();
  }, []);

  const changeLocale = (next: Locale) => {
    setLocaleState(next);
    void saveLocale(next);
  };

  // Load categories & villages with offline cache fallback
  const loadReferenceData = useCallback(async () => {
    try {
      const [cats, vs] = await Promise.all([
        mobileFetch<CategoryItem[]>(`/categories?locale=${locale}`, { locale }),
        mobileFetch<VillageItem[]>('/service-area/villages', { locale }),
      ]);
      setCategories(cats);
      setVillages(vs);
      if (vs[0]) setVillageId((prev) => prev || vs[0].id);
      setIsOffline(false);
      await Promise.all([saveCachedJson('categories', cats), saveCachedJson('villages', vs)]);
    } catch {
      setIsOffline(true);
      const [cachedCats, cachedVillages] = await Promise.all([
        loadCachedJson<CategoryItem[]>('categories'),
        loadCachedJson<VillageItem[]>('villages'),
      ]);
      if (cachedCats) setCategories(cachedCats);
      if (cachedVillages) {
        setVillages(cachedVillages);
        if (cachedVillages[0]) setVillageId((prev) => prev || cachedVillages[0].id);
      }
    }
  }, [locale]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  // Save onboarding draft continuously so closing app mid-signup does not lose progress
  useEffect(() => {
    if (authStep !== 'APP' && mobile.trim().length > 0) {
      void saveSignupDraft({
        mobile,
        displayName,
        villageId,
        skillIds,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [authStep, mobile, displayName, villageId, skillIds]);

  const fetchJobs = useCallback(
    async (qOverride?: string) => {
      const params = new URLSearchParams({ locale, limit: '15' });
      const qVal = qOverride ?? searchQ;
      if (qVal.trim()) params.set('q', qVal.trim());
      if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
      if (selectedWorkMode) params.set('workMode', selectedWorkMode);

      try {
        const data = await mobileFetch<{ items?: MobileJobCardItem[] }>(
          `/jobs/search?${params.toString()}`,
          { locale },
        );
        setJobs(Array.isArray(data.items) ? data.items : []);
        setIsOffline(false);
      } catch {
        setIsOffline(true);
      }
    },
    [locale, searchQ, selectedCategoryId, selectedWorkMode],
  );

  const fetchWorkerData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [apps, inbox] = await Promise.all([
        mobileFetch<MobileApplicationItem[]>('/me/applications', { token: accessToken, locale }),
        mobileFetch<{ items?: NotificationItem[] }>('/me/notifications', {
          token: accessToken,
          locale,
        }),
      ]);
      setMyApps(Array.isArray(apps) ? apps : []);
      setNotifications(Array.isArray(inbox.items) ? inbox.items : []);
      setIsOffline(false);
    } catch {
      setIsOffline(true);
    }
  }, [accessToken, locale]);

  const flushPendingOfflineActions = useCallback(async () => {
    await loadReferenceData();
    if (!accessToken) return;
    const res = await syncOfflineQueue(async (item) => {
      try {
        await mobileFetch(item.path, {
          method: item.method,
          token: accessToken,
          locale,
          headers: { 'Idempotency-Key': item.idempotencyKey },
          body: JSON.stringify(item.body),
        });
        return true;
      } catch {
        return false;
      }
    });
    setPendingSyncCount(res.remaining.length);
    if (res.syncedCount > 0) {
      await fetchWorkerData();
    }
  }, [accessToken, fetchWorkerData, loadReferenceData, locale]);

  useEffect(() => {
    if (authStep === 'APP') {
      void fetchJobs();
      void fetchWorkerData();
    }
  }, [authStep, fetchJobs, fetchWorkerData]);

  const sendOtp = async () => {
    setError(null);
    try {
      await mobileFetch('/auth/otp/request', {
        method: 'POST',
        locale,
        body: JSON.stringify({ mobile, preferredLanguage: locale }),
      });
      setIsOffline(false);
      setAuthStep('OTP');
    } catch (err) {
      if (err instanceof NetworkUnavailableError) setIsOffline(true);
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    }
  };

  const verifyOtp = async () => {
    setError(null);
    try {
      const data = await mobileFetch<{ accessToken?: string }>('/auth/otp/verify', {
        method: 'POST',
        locale,
        body: JSON.stringify({
          mobile,
          otp,
          requestedRole: UserRole.WORKER,
          preferredLanguage: locale,
        }),
      });
      if (!data.accessToken) {
        setError(t.errors.INTERNAL_ERROR);
        return;
      }
      setAccessToken(data.accessToken);
      await saveAccessToken(data.accessToken);
      await saveSignupDraft(null);
      setAuthStep('CONFIRMED');
    } catch (err) {
      if (err instanceof NetworkUnavailableError) setIsOffline(true);
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    }
  };

  const applyToJob = async (jobId: string) => {
    if (!accessToken) return;
    setError(null);
    setStatusMsg(null);
    const idempotencyKey = `mobile-apply-${jobId}`;
    const body = { workerContactConsent: true };

    try {
      const data = await mobileFetch<{ alreadyApplied?: boolean }>(`/jobs/${jobId}/applications`, {
        method: 'POST',
        token: accessToken,
        locale,
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(body),
      });
      setStatusMsg(
        data.alreadyApplied ? t.applications.alreadyApplied : t.applications.applySuccess,
      );
      await fetchWorkerData();
    } catch (err) {
      if (err instanceof NetworkUnavailableError) {
        const next = await pushOfflineMutation({
          id: idempotencyKey,
          idempotencyKey,
          path: `/jobs/${jobId}/applications`,
          method: 'POST',
          body,
        });
        setPendingSyncCount(next.length);
        setIsOffline(true);
        setStatusMsg(t.offline.queuedActionNotice);
        return;
      }
      setError(err instanceof Error ? err.message : t.errors.INTERNAL_ERROR);
    }
  };

  const revealContact = async (applicationId: string) => {
    if (!accessToken) return;
    try {
      const data = await mobileFetch<ApprovedContact>(`/applications/${applicationId}/contact`, {
        token: accessToken,
        locale,
      });
      setRevealedContacts((prev) => ({ ...prev, [applicationId]: data }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.contact.consentPending);
    }
  };

  const saveProfile = async () => {
    if (!accessToken) return;
    setError(null);
    setStatusMsg(null);
    const body = {
      displayName,
      villageId,
      skillCategoryIds: skillIds,
      experienceLevel,
      availabilityStatus,
      isAdultConfirmed: true,
    };
    const idempotencyKey = `mobile-profile-${Date.now()}`;

    try {
      await mobileFetch('/me/worker-profile', {
        method: 'PUT',
        token: accessToken,
        locale,
        body: JSON.stringify(body),
      });
      setStatusMsg(t.worker.profileSaved);
    } catch (err) {
      if (err instanceof NetworkUnavailableError) {
        const next = await pushOfflineMutation({
          id: idempotencyKey,
          idempotencyKey,
          path: '/me/worker-profile',
          method: 'PUT',
          body,
        });
        setPendingSyncCount(next.length);
        setIsOffline(true);
        setStatusMsg(t.offline.queuedActionNotice);
        return;
      }
      setError(err instanceof Error ? err.message : t.errors.VALIDATION_ERROR);
    }
  };

  const toggleSkill = (id: string) => {
    setSkillIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <PrivacyModal visible={privacyVisible} t={t} onClose={() => setPrivacyVisible(false)} />

      <View style={styles.header}>
        <Text style={styles.brand} accessibilityRole="header">
          {t.common.appName}
        </Text>
        <View style={styles.langRow}>
          {SUPPORTED_LOCALES.map((loc) => (
            <TouchableOpacity
              key={loc}
              style={[styles.langChip, locale === loc && styles.langChipActive]}
              onPress={() => changeLocale(loc)}
              accessibilityRole="button"
              accessibilityLabel={`${t.common.languageLabel}: ${loc.toUpperCase()}`}
            >
              <Text style={[styles.langText, locale === loc && styles.langTextActive]}>
                {loc.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {authStep === 'APP' && !selectedJob && activeTab === 'SEARCH' ? (
        <View style={styles.contentFlex}>
          <OfflineBanner
            isOffline={isOffline}
            pendingCount={pendingSyncCount}
            t={t}
            onRetrySync={() => void flushPendingOfflineActions()}
          />
          <TextInput
            style={styles.input}
            placeholder={t.home.searchPlaceholder}
            value={searchQ}
            onChangeText={setSearchQ}
            accessibilityLabel={t.jobs.searchTitle}
          />
          <View style={styles.chipRow}>
            {[
              ['', t.jobs.filterAll],
              [WorkMode.ONSITE, t.jobs.onsite],
              [WorkMode.REMOTE, t.jobs.remote],
            ].map(([val, label]) => (
              <TouchableOpacity
                key={val || 'all'}
                style={[styles.chip, selectedWorkMode === val && styles.chipActive]}
                onPress={() => setSelectedWorkMode(val)}
                accessibilityRole="button"
              >
                <Text style={styles.chipText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => void fetchJobs()}
            accessibilityRole="button"
          >
            <Text style={styles.primaryBtnText}>{t.common.search}</Text>
          </TouchableOpacity>

          <FlatList
            data={jobs}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <JobCard job={item} onPress={setSelectedJob} />}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            removeClippedSubviews
            ListEmptyComponent={<Text style={styles.subtitle}>{t.jobs.noResults}</Text>}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <OfflineBanner
            isOffline={isOffline}
            pendingCount={pendingSyncCount}
            t={t}
            onRetrySync={() => void flushPendingOfflineActions()}
          />
          <Text style={styles.yeolaNotice}>{t.common.yeolaNotice}</Text>
          {error ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          {statusMsg ? <Text style={styles.successText}>{statusMsg}</Text> : null}

          {authStep === 'MOBILE' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.auth.title}</Text>
              <Text style={styles.subtitle}>{t.auth.subtitle}</Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                placeholder={t.auth.mobilePlaceholder}
                value={mobile}
                onChangeText={setMobile}
                accessibilityLabel={t.auth.mobileLabel}
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => setAuthStep('CONFIRM')}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.auth.sendOtp}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setPrivacyVisible(true)}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>{t.privacy.readPrivacyLink}</Text>
              </TouchableOpacity>
            </View>
          )}

          {authStep === 'CONFIRM' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>{t.auth.confirmMobilePrompt}</Text>
              <Text style={styles.title}>{mobile}</Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void sendOtp()}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.common.confirm}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setAuthStep('MOBILE')}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>{t.auth.editNumber}</Text>
              </TouchableOpacity>
            </View>
          )}

          {authStep === 'OTP' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.auth.otpLabel}</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={setOtp}
                accessibilityLabel={t.auth.otpLabel}
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void verifyOtp()}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.auth.verifyOtp}</Text>
              </TouchableOpacity>
            </View>
          )}

          {authStep === 'CONFIRMED' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.onboarding.stepCompleteTitle}</Text>
              <Text style={styles.bodyText}>{t.onboarding.stepCompleteBody}</Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => setAuthStep('APP')}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.common.home}</Text>
              </TouchableOpacity>
            </View>
          )}

          {authStep === 'APP' && selectedJob && (
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setSelectedJob(null)}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>{t.common.back}</Text>
              </TouchableOpacity>
              <Text style={styles.title}>{selectedJob.title}</Text>
              <Text style={styles.subtitle}>{selectedJob.businessName}</Text>
              <Text style={styles.rateText}>
                ₹{selectedJob.rateAmount} / {selectedJob.paymentUnit}
              </Text>
              <Text style={styles.subtitle}>
                {selectedJob.villageMarathiName ?? selectedJob.villageCanonicalName} •{' '}
                {selectedJob.workMode}
              </Text>
              <Text style={styles.bodyText}>{selectedJob.description}</Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void applyToJob(selectedJob.id)}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.applications.applyButton}</Text>
              </TouchableOpacity>
            </View>
          )}

          {authStep === 'APP' && !selectedJob && activeTab === 'HOME' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.home.popularCategories}</Text>
              <View style={styles.guidanceBox}>
                <Text style={styles.label}>{t.onboarding.voiceHintTitle}</Text>
                <Text style={styles.subtitle}>
                  {voiceActiveHint ? t.onboarding.voiceHintBody : t.onboarding.manualVillageNoGps}
                </Text>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => setVoiceActiveHint((v) => !v)}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryBtnText}>{t.onboarding.listenGuidance}</Text>
                </TouchableOpacity>
              </View>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.catItem}
                  onPress={() => {
                    setSelectedCategoryId(cat.id);
                    setActiveTab('SEARCH');
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.catText}>{cat.displayName}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {authStep === 'APP' && !selectedJob && activeTab === 'APPS' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.applications.myApplicationsTitle}</Text>
              {myApps.length === 0 ? (
                <Text style={styles.subtitle}>{t.applications.noApplications}</Text>
              ) : (
                myApps.map((app) => {
                  const contact = revealedContacts[app.id];
                  return (
                    <View key={app.id} style={styles.jobCard}>
                      <Text style={styles.catText}>{app.job.title}</Text>
                      <Text style={styles.subtitle}>
                        {app.job.business.name} • {app.status}
                      </Text>
                      {app.contactUnlocked && !contact && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          onPress={() => void revealContact(app.id)}
                          accessibilityRole="button"
                        >
                          <Text style={styles.primaryBtnText}>
                            {t.contact.approvedContactTitle}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {contact && (
                        <View style={{ gap: 6 }}>
                          <Text style={styles.rateText}>{contact.phone}</Text>
                          {contact.telUri && (
                            <TouchableOpacity
                              style={styles.secondaryBtn}
                              onPress={() => void Linking.openURL(contact.telUri!)}
                              accessibilityRole="button"
                            >
                              <Text style={styles.secondaryBtnText}>{t.contact.callOption}</Text>
                            </TouchableOpacity>
                          )}
                          {contact.whatsappUri && (
                            <TouchableOpacity
                              style={styles.secondaryBtn}
                              onPress={() =>
                                void Linking.openURL(contact.whatsappUri!).catch(() =>
                                  setError(t.contact.noWhatsappFallback),
                                )
                              }
                              accessibilityRole="button"
                            >
                              <Text style={styles.secondaryBtnText}>
                                {t.contact.whatsappOption}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {authStep === 'APP' && !selectedJob && activeTab === 'INBOX' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.notifications.inboxTitle}</Text>
              {notifications.length === 0 ? (
                <Text style={styles.subtitle}>{t.notifications.noNotifications}</Text>
              ) : (
                notifications.map((n) => (
                  <View key={n.id} style={styles.catItem}>
                    <Text style={styles.catText}>{n.type}</Text>
                  </View>
                ))
              )}
            </View>
          )}

          {authStep === 'APP' && !selectedJob && activeTab === 'PROFILE' && (
            <View style={styles.card}>
              <Text style={styles.title}>{t.worker.profileTitle}</Text>
              <Text style={styles.subtitle}>{t.worker.noResumeNote}</Text>
              <Text style={styles.subtitle}>{t.onboarding.manualVillageNoGps}</Text>
              <TextInput
                style={styles.input}
                placeholder={t.worker.displayName}
                value={displayName}
                onChangeText={setDisplayName}
                accessibilityLabel={t.worker.displayName}
              />

              <Text style={styles.label}>{t.worker.selectVillage}</Text>
              <View style={styles.chipRow}>
                {villages.map((v) => (
                  <TouchableOpacity
                    key={v.id}
                    style={[styles.chip, villageId === v.id && styles.chipActive]}
                    onPress={() => setVillageId(v.id)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.chipText}>{v.marathiName ?? v.canonicalName}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>{t.worker.selectSkills}</Text>
              <View style={styles.chipRow}>
                {categories
                  .flatMap((c) => [c, ...c.children])
                  .map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.chip, skillIds.includes(item.id) && styles.chipActive]}
                      onPress={() => toggleSkill(item.id)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.chipText}>{item.displayName}</Text>
                    </TouchableOpacity>
                  ))}
              </View>

              <View style={styles.chipRow}>
                <TouchableOpacity
                  style={[styles.chip, experienceLevel === 'FRESHER' && styles.chipActive]}
                  onPress={() => setExperienceLevel('FRESHER')}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{t.worker.fresher}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, experienceLevel === 'EXPERIENCED' && styles.chipActive]}
                  onPress={() => setExperienceLevel('EXPERIENCED')}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{t.worker.experienced}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.chipRow}>
                <TouchableOpacity
                  style={[styles.chip, availabilityStatus === 'AVAILABLE' && styles.chipActive]}
                  onPress={() => setAvailabilityStatus('AVAILABLE')}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{t.worker.available}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, availabilityStatus === 'BUSY' && styles.chipActive]}
                  onPress={() => setAvailabilityStatus('BUSY')}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{t.worker.busy}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void saveProfile()}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>{t.common.save}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setPrivacyVisible(true)}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>{t.privacy.readPrivacyLink}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {authStep === 'APP' && (
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.tabBtn}
            onPress={() => {
              setSelectedJob(null);
              setActiveTab('HOME');
            }}
            accessibilityRole="tab"
          >
            <Text style={styles.tabText}>{t.common.home}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.tabBtn}
            onPress={() => {
              setSelectedJob(null);
              setActiveTab('SEARCH');
            }}
            accessibilityRole="tab"
          >
            <Text style={styles.tabText}>{t.common.search}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.tabBtn}
            onPress={() => {
              setSelectedJob(null);
              setActiveTab('APPS');
            }}
            accessibilityRole="tab"
          >
            <Text style={styles.tabText}>{t.applications.myApplicationsTitle}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.tabBtn}
            onPress={() => {
              setSelectedJob(null);
              setActiveTab('INBOX');
            }}
            accessibilityRole="tab"
          >
            <Text style={styles.tabText}>{t.notifications.inboxTitle}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.tabBtn}
            onPress={() => {
              setSelectedJob(null);
              setActiveTab('PROFILE');
            }}
            accessibilityRole="tab"
          >
            <Text style={styles.tabText}>{t.worker.profileTitle}</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: DESIGN_TOKENS.colors.background },
  header: {
    backgroundColor: DESIGN_TOKENS.colors.primaryNavy,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 6 },
  langChip: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
  },
  langChipActive: {
    backgroundColor: DESIGN_TOKENS.colors.warmYellow,
    borderColor: DESIGN_TOKENS.colors.warmYellow,
  },
  langText: { color: '#FFFFFF', fontWeight: '600' },
  langTextActive: { color: DESIGN_TOKENS.colors.primaryNavy },
  content: { padding: 16, gap: 16 },
  contentFlex: { flex: 1, padding: 16, gap: 12 },
  yeolaNotice: { color: DESIGN_TOKENS.colors.primaryNavy, fontWeight: '600' },
  card: {
    backgroundColor: DESIGN_TOKENS.colors.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    gap: 12,
  },
  guidanceBox: {
    backgroundColor: DESIGN_TOKENS.colors.paleYellow,
    padding: 12,
    borderRadius: 10,
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: '700', color: DESIGN_TOKENS.colors.primaryNavy },
  subtitle: { fontSize: 14, color: DESIGN_TOKENS.colors.textMuted },
  label: { fontSize: 14, fontWeight: '700', color: DESIGN_TOKENS.colors.primaryNavy },
  bodyText: { fontSize: 15, color: DESIGN_TOKENS.colors.textPrimary, lineHeight: 22 },
  rateText: { fontSize: 16, fontWeight: '700', color: DESIGN_TOKENS.colors.primaryNavy },
  input: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: DESIGN_TOKENS.colors.textPrimary,
    backgroundColor: DESIGN_TOKENS.colors.surface,
  },
  primaryBtn: {
    minHeight: DESIGN_TOKENS.touchTarget.recommendedPx,
    backgroundColor: DESIGN_TOKENS.colors.warmYellow,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: { color: DESIGN_TOKENS.colors.primaryNavy, fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: { color: DESIGN_TOKENS.colors.primaryNavy, fontWeight: '600' },
  errorText: { color: DESIGN_TOKENS.colors.error, fontWeight: '600' },
  successText: { color: DESIGN_TOKENS.colors.success, fontWeight: '700' },
  catItem: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    justifyContent: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: DESIGN_TOKENS.colors.border,
  },
  catText: { fontSize: 16, color: DESIGN_TOKENS.colors.textPrimary, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: DESIGN_TOKENS.touchTarget.minPx,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    backgroundColor: DESIGN_TOKENS.colors.background,
  },
  chipActive: {
    backgroundColor: DESIGN_TOKENS.colors.paleYellow,
    borderColor: DESIGN_TOKENS.colors.warmYellow,
  },
  chipText: { fontSize: 13, color: DESIGN_TOKENS.colors.primaryNavy, fontWeight: '600' },
  jobCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: DESIGN_TOKENS.colors.border,
    borderRadius: 10,
    gap: 6,
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: DESIGN_TOKENS.colors.border,
    backgroundColor: DESIGN_TOKENS.colors.surface,
  },
  tabBtn: {
    flex: 1,
    minHeight: DESIGN_TOKENS.touchTarget.recommendedPx,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabText: { color: DESIGN_TOKENS.colors.primaryNavy, fontWeight: '700', fontSize: 11 },
});
