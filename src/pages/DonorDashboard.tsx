import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Search,
  ClipboardList,
  History,
  Siren,
  Bell,
  UserCircle,
  MessageSquare,
  Calendar,
  MapPin,
  Clock,
  CheckCheck,
} from 'lucide-react';
import type {
  AuthUser,
  DonationCamp,
  CampRegistration,
  DonationRecord,
  EmergencyRequest,
  NotificationItem,
  ComplaintItem,
} from '../types.ts';
import { apiRequest } from '../api.ts';
import { DashboardShell, type NavItem } from '../components/DashboardShell.tsx';
import { StatTile, StatusTag, EmptyState, SkeletonRows, Pagination, Modal } from '../components/ui.tsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function DonorDashboard({
  user,
  onLogout,
  onHome,
  onNotify,
  onUserUpdate,
}: {
  user: AuthUser;
  onLogout: () => void;
  onHome: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
  onUserUpdate: (u: AuthUser) => void;
}) {
  const [tab, setTab] = useState('overview');

  // Overview
  const [overview, setOverview] = useState<{
    profileCompletion: number;
    bloodGroup: string;
    city: string;
    upcomingCamps: number;
    myRegistrations: number;
    pendingRegistrations: number;
    completedDonations: number;
    activeEmergencies: number;
    recentNotifications: NotificationItem[];
    upcomingRegisteredCamps: CampRegistration[];
  } | null>(null);

  // Camps
  const [camps, setCamps] = useState<DonationCamp[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [campSearch, setCampSearch] = useState('');
  const [campCity, setCampCity] = useState('');
  const [campDate, setCampDate] = useState('');
  const [campStatus, setCampStatus] = useState('');
  const [campPage, setCampPage] = useState(1);
  const [campTotalPages, setCampTotalPages] = useState(1);
  const [campsLoading, setCampsLoading] = useState(false);
  const [registerModalCamp, setRegisterModalCamp] = useState<DonationCamp | null>(null);
  const [registerNotes, setRegisterNotes] = useState('');

  // Registrations & History
  const [registrations, setRegistrations] = useState<CampRegistration[]>([]);
  const [cancelReg, setCancelReg] = useState<CampRegistration | null>(null);
  const [history, setHistory] = useState<DonationRecord[]>([]);

  // Emergencies
  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [respondEmg, setRespondEmg] = useState<EmergencyRequest | null>(null);
  const [availNote, setAvailNote] = useState('');

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Profile & Password
  const [profile, setProfile] = useState({
    fullName: user.fullName,
    email: user.email,
    mobileNumber: user.mobileNumber,
    dateOfBirth: '',
    gender: '',
    bloodGroup: 'O+',
    city: '',
    area: '',
    address: '',
    emergencyAlertsEnabled: true,
    campRemindersEnabled: true,
    hideProfileFromNonCampOrganizers: true,
  });
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confPwd, setConfPwd] = useState('');

  // Complaints
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [cmpCategory, setCmpCategory] = useState('Camp Scheduling');
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<typeof overview>('/api/donor/overview');
      setOverview(data);
    } catch {
      onNotify('error', 'Failed to load dashboard overview.');
    }
  }, [onNotify]);

  const loadCamps = useCallback(async () => {
    setCampsLoading(true);
    try {
      const q = new URLSearchParams({ page: String(campPage), pageSize: '6' });
      if (campSearch.trim()) q.set('search', campSearch.trim());
      if (campCity) q.set('city', campCity);
      if (campDate) q.set('date', campDate);
      if (campStatus) q.set('status', campStatus);
      const res = await apiRequest<{ items: DonationCamp[]; totalPages: number; cities: string[] }>(
        `/api/donor/camps?${q.toString()}`
      );
      setCamps(res.items);
      setCampTotalPages(res.totalPages);
      setCities(res.cities);
    } catch {
      onNotify('error', 'Failed to load camps.');
    } finally {
      setCampsLoading(false);
    }
  }, [campPage, campSearch, campCity, campDate, campStatus, onNotify]);

  const loadRegistrations = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: CampRegistration[] }>('/api/donor/registrations');
      setRegistrations(res.items);
    } catch {
      onNotify('error', 'Failed to load registrations.');
    }
  }, [onNotify]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: DonationRecord[] }>('/api/donor/history');
      setHistory(res.items);
    } catch {
      onNotify('error', 'Failed to load donation history.');
    }
  }, [onNotify]);

  const loadEmergencies = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: EmergencyRequest[] }>('/api/donor/emergency-requests');
      setEmergencies(res.items);
    } catch {
      onNotify('error', 'Failed to load emergency requests.');
    }
  }, [onNotify]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ unreadCount: number; items: NotificationItem[] }>('/api/notifications');
      setUnreadCount(res.unreadCount);
      setNotifications(res.items);
    } catch {
      // ignore
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const res = await apiRequest<typeof profile>('/api/donor/profile');
      setProfile(res);
    } catch {
      onNotify('error', 'Failed to load profile.');
    }
  }, [onNotify]);

  const loadComplaints = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: ComplaintItem[] }>('/api/donor/complaints');
      setComplaints(res.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    if (tab === 'overview') void loadOverview();
    if (tab === 'camps') void loadCamps();
    if (tab === 'registrations') void loadRegistrations();
    if (tab === 'history') void loadHistory();
    if (tab === 'emergencies') void loadEmergencies();
    if (tab === 'profile') void loadProfile();
    if (tab === 'support') void loadComplaints();
  }, [tab, loadOverview, loadCamps, loadRegistrations, loadHistory, loadEmergencies, loadNotifications, loadProfile, loadComplaints]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'camps', label: 'Discover Camps', icon: Search },
    { id: 'registrations', label: 'My Registrations', icon: ClipboardList, badge: overview?.pendingRegistrations },
    { id: 'history', label: 'Donation History', icon: History },
    { id: 'emergencies', label: 'Emergency Requests', icon: Siren, badge: overview?.activeEmergencies },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'profile', label: 'Profile & Privacy', icon: UserCircle },
    { id: 'support', label: 'Support', icon: MessageSquare },
  ];

  const handleRegisterCamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerModalCamp) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/donor/camps/${registerModalCamp.id}/register`,
        { method: 'POST', body: JSON.stringify({ notes: registerNotes }) }
      );
      onNotify('success', res.message);
      setRegisterModalCamp(null);
      setRegisterNotes('');
      void loadCamps();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to register.');
    }
  };

  const handleCancelRegistration = async () => {
    if (!cancelReg) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/donor/registrations/${cancelReg.id}/cancel`,
        { method: 'POST' }
      );
      onNotify('success', res.message);
      setCancelReg(null);
      void loadRegistrations();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to cancel registration.');
    }
  };

  const handleEmergencyRespond = async (withdraw = false) => {
    if (!respondEmg) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/donor/emergency-requests/${respondEmg.id}/respond`,
        { method: 'POST', body: JSON.stringify({ availabilityNote: availNote, withdraw }) }
      );
      onNotify('success', res.message);
      setRespondEmg(null);
      setAvailNote('');
      void loadEmergencies();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit response.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/donor/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      onNotify('success', res.message);
      onUserUpdate({ ...user, fullName: profile.fullName });
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd, confirmPassword: confPwd }),
      });
      onNotify('success', res.message);
      setCurPwd('');
      setNewPwd('');
      setConfPwd('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/public/complaints', {
        method: 'POST',
        body: JSON.stringify({
          name: user.fullName,
          email: user.email,
          category: cmpCategory,
          subject: cmpSubject,
          description: cmpDesc,
        }),
      });
      onNotify('success', res.message);
      setCmpSubject('');
      setCmpDesc('');
      void loadComplaints();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit ticket.');
    }
  };

  return (
    <DashboardShell
      user={user}
      roleLabel="Donor Portal"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={onLogout}
      onHome={onHome}
      headerAction={
        <button
          type="button"
          onClick={() => setTab('camps')}
          className="px-3.5 py-2 rounded-md bg-[#7A0C18] text-white text-xs font-semibold hover:bg-[#520710] whitespace-nowrap shrink-0"
        >
          Find a Camp
        </button>
      }
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">
                Welcome back, {user.fullName.split(' ')[0]}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {overview ? `${overview.bloodGroup} · ${overview.city}` : 'Loading your donor summary...'}
              </p>
            </div>
            {overview && (
              <div className="bg-white border border-[#F4C8D6] rounded-lg px-4 py-2.5 min-w-[210px]">
                <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                  <span>Profile completion</span>
                  <span className="font-mono font-semibold text-[#4A0815] tabular-nums">{overview.profileCompletion}%</span>
                </div>
                <div className="h-2 rounded bg-slate-100 overflow-hidden">
                  <div className="h-full bg-[#7A0C18]" style={{ width: `${overview.profileCompletion}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile label="Available Upcoming Camps" value={overview?.upcomingCamps ?? '—'} note="Open & Admin-approved" />
            <StatTile label="My Camp Registrations" value={overview?.myRegistrations ?? '—'} note="Active & past records" />
            <StatTile label="Pending Registrations" value={overview?.pendingRegistrations ?? '—'} note="Awaiting organizer review" />
            <StatTile label="Completed Donations" value={overview?.completedDonations ?? '—'} note="Verified by medical staff" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#F4C8D6] rounded-lg p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-[#4A0815]">Upcoming Registered Camps</h2>
                <button type="button" onClick={() => setTab('registrations')} className="text-xs font-semibold text-[#7A0C18] hover:underline">
                  View all
                </button>
              </div>
              {!overview ? (
                <SkeletonRows count={3} />
              ) : overview.upcomingRegisteredCamps.length === 0 ? (
                <EmptyState
                  title="No upcoming camp registrations"
                  description="Browse approved donation camps in your city and reserve a slot."
                  action={
                    <button type="button" onClick={() => setTab('camps')} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-xs font-semibold">
                      Discover Camps
                    </button>
                  }
                />
              ) : (
                <div className="divide-y divide-rose-100">
                  {overview.upcomingRegisteredCamps.map((reg) => (
                    <div key={reg.id} className="py-3 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{reg.campTitle}</div>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {reg.registrationCode} · {reg.campDate} · {reg.startTime}–{reg.endTime}
                        </div>
                        <div className="text-xs text-slate-500">{reg.venueName}, {reg.city}</div>
                      </div>
                      <StatusTag status={reg.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-[#F4C8D6] rounded-lg p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-[#4A0815]">Recent Notifications</h2>
                <button type="button" onClick={() => setTab('notifications')} className="text-xs font-semibold text-[#7A0C18] hover:underline">
                  Open inbox
                </button>
              </div>
              {!overview ? (
                <SkeletonRows count={3} />
              ) : overview.recentNotifications.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No notifications yet.</p>
              ) : (
                <div className="divide-y divide-rose-100">
                  {overview.recentNotifications.map((n) => (
                    <div key={n.id} className="py-3">
                      <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'camps' && (
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Discover Donation Camps</h1>
            <p className="mt-1 text-sm text-slate-600">Only verified, Administrator-approved camps appear here.</p>
          </div>

          <div className="bg-white border border-[#F4C8D6] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={campSearch}
              onChange={(e) => { setCampSearch(e.target.value); setCampPage(1); }}
              placeholder="Search title, venue, organizer..."
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <select
              value={campCity}
              onChange={(e) => { setCampCity(e.target.value); setCampPage(1); }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">All cities</option>
              {cities.map((c, idx) => <option key={`${c}-${idx}`} value={c}>{c}</option>)}
            </select>
            <input
              type="date"
              value={campDate}
              onChange={(e) => { setCampDate(e.target.value); setCampPage(1); }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <select
              value={campStatus}
              onChange={(e) => { setCampStatus(e.target.value); setCampPage(1); }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">All statuses</option>
              <option value="APPROVED">Open / Approved</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>

          {campsLoading ? (
            <SkeletonRows count={4} />
          ) : camps.length === 0 ? (
            <EmptyState title="No camps found" description="Adjust your search filters to explore other donation camps." />
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {camps.map((camp) => {
                  const isRegistered = Boolean(camp.myRegistrationStatus && camp.myRegistrationStatus !== 'CANCELLED');
                  const isFull = camp.availableSlots <= 0;
                  const canRegister = camp.status === 'APPROVED' && !isRegistered && !isFull;
                  return (
                    <article key={camp.id} className="bg-white border border-[#F4C8D6] rounded-lg p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-semibold text-[#4A0815] leading-snug">{camp.title}</h3>
                          <StatusTag status={camp.status} />
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{camp.organizerName}</p>
                        <p className="text-sm text-slate-600 mt-3">{camp.description}</p>
                        <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-mono tabular-nums">{camp.campDate}</span>
                            <span>·</span>
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-mono tabular-nums">{camp.startTime}–{camp.endTime}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{camp.venueName}, {camp.city}</span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                        <div className="text-xs text-slate-600">
                          <span className="font-mono font-semibold text-[#4A0815] tabular-nums">{camp.availableSlots}</span> slots left
                        </div>
                        {isRegistered ? (
                          <StatusTag status={camp.myRegistrationStatus!} />
                        ) : (
                          <button
                            type="button"
                            disabled={!canRegister}
                            onClick={() => setRegisterModalCamp(camp)}
                            className="px-3 py-1.5 rounded-md bg-[#7A0C18] text-white text-xs font-semibold hover:bg-[#520710] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {isFull ? 'Camp Full' : camp.status === 'COMPLETED' ? 'Closed' : 'Register'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              <Pagination page={campPage} totalPages={campTotalPages} onPage={setCampPage} />
            </>
          )}
        </div>
      )}

      {tab === 'registrations' && (
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">My Camp Registrations</h1>
            <p className="mt-1 text-sm text-slate-600">Track approval status and manage upcoming reservations.</p>
          </div>
          {registrations.length === 0 ? (
            <EmptyState
              title="No registrations yet"
              description="Once you register for a donation camp, your registration ID and approval status will appear here."
              action={
                <button type="button" onClick={() => setTab('camps')} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-xs font-semibold">
                  Browse Camps
                </button>
              }
            />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Reg. ID</th>
                    <th className="px-4 py-3">Camp</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Organizer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F8D7E2]">
                  {registrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-[#4A0815] tabular-nums">{reg.registrationCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{reg.campTitle}</div>
                        <div className="text-xs text-slate-500">{reg.venueName}, {reg.city}</div>
                        {reg.rejectionReason && (
                          <div className="text-xs text-[#7A0C18] mt-1">Reason: {reg.rejectionReason}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                        {reg.campDate}<br />{reg.startTime}–{reg.endTime}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{reg.organizerName}</td>
                      <td className="px-4 py-3"><StatusTag status={reg.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {['PENDING', 'APPROVED'].includes(reg.status) ? (
                          <button
                            type="button"
                            onClick={() => setCancelReg(reg)}
                            className="text-xs font-semibold text-[#7A0C18] hover:underline"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Verified Donation History</h1>
            <p className="mt-1 text-sm text-slate-600">
              Completed donations can only be recorded by authorized camp organizers or administrators after medical screening.
            </p>
          </div>
          {history.length === 0 ? (
            <EmptyState
              title="No completed donations recorded yet"
              description="After attending a camp, the organizer will record your verified screening and donation outcome."
            />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Camp & Location</th>
                    <th className="px-4 py-3">Organizer</th>
                    <th className="px-4 py-3">Medical Screening Outcome</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F8D7E2]">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">{h.donationDate}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{h.campTitle}</div>
                        <div className="text-xs text-slate-500">{h.venueName}, {h.city} · {h.registrationCode}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{h.organizerName}</td>
                      <td className="px-4 py-3 text-slate-600">{h.screeningOutcome}</td>
                      <td className="px-4 py-3"><StatusTag status={h.completionStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'emergencies' && (
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Verified Blood Emergency Requests</h1>
            <p className="mt-1 text-sm text-slate-600">
              You may voluntarily express your availability. Your phone number and exact address are never publicly shared, and donors are never automatically assigned to patients.
            </p>
          </div>
          {emergencies.length === 0 ? (
            <EmptyState title="No active emergency requests" description="Check back later or ensure emergency alerts are enabled in your profile." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {emergencies.map((emg) => (
                <div key={emg.id} className="bg-white border border-[#F4C8D6] rounded-lg p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xl font-bold text-[#7A0C18]">{emg.requiredBloodGroup}</span>
                        <div>
                          <div className="text-sm font-semibold text-[#4A0815]">{emg.organizationName}</div>
                          <div className="text-xs text-slate-500">{emg.city} · Required by {emg.requiredDate}</div>
                        </div>
                      </div>
                      <StatusTag status={emg.urgency} />
                    </div>
                    <p className="mt-3 text-sm text-slate-600">{emg.contactInstructions}</p>
                    <div className="mt-3 text-xs text-slate-500 font-mono tabular-nums">
                      Units needed: {emg.unitsNeeded} · Voluntary responses: {emg.responseCount}
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <StatusTag status={emg.myResponseStatus || emg.status} />
                    {emg.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => setRespondEmg(emg)}
                        className="px-3.5 py-1.5 rounded-md bg-[#7A0C18] text-white text-xs font-semibold hover:bg-[#520710]"
                      >
                        {emg.myResponseStatus === 'VOLUNTEERED' ? 'Update / Withdraw' : 'Volunteer Availability'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">Notifications</h1>
              <p className="mt-1 text-sm text-slate-600">
                {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
                  void loadNotifications();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50"
              >
                <CheckCheck className="w-4 h-4" />
                Mark all as read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <EmptyState title="No notifications yet" description="Camp confirmations, updates, and verified alerts will appear here." />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg divide-y divide-[#F8D7E2]">
              {notifications.map((n) => (
                <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-[#FFE4EC]/50'}`}>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                    <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                    <div className="text-xs font-mono text-slate-400 mt-1.5 tabular-nums">
                      {n.createdAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                        void loadNotifications();
                      }}
                      className="text-xs font-semibold text-[#7A0C18] hover:underline shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-7 bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#4A0815]">Personal Profile & Privacy</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
                <select value={profile.bloodGroup} onChange={(e) => setProfile({ ...profile, bloodGroup: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                  {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email (Read-only)</label>
                <input disabled value={profile.email} className="w-full px-3 py-2 text-sm border border-[#F4C8D6] rounded-md bg-slate-50 text-slate-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile (Read-only)</label>
                <input disabled value={profile.mobileNumber} className="w-full px-3 py-2 text-sm border border-[#F4C8D6] rounded-md bg-slate-50 text-slate-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input required value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Area</label>
                <input required value={profile.area} onChange={(e) => setProfile({ ...profile, area: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="pt-3 border-t border-[#F4C8D6] space-y-2.5 text-sm">
              <div className="font-semibold text-[#4A0815]">Privacy Preferences</div>
              <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                <input type="checkbox" checked={profile.emergencyAlertsEnabled} onChange={(e) => setProfile({ ...profile, emergencyAlertsEnabled: e.target.checked })} />
                Receive in-app alerts for verified emergency requests matching my blood group
              </label>
              <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                <input type="checkbox" checked={profile.campRemindersEnabled} onChange={(e) => setProfile({ ...profile, campRemindersEnabled: e.target.checked })} />
                Receive camp registration & schedule change updates
              </label>
              <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                <input type="checkbox" checked={profile.hideProfileFromNonCampOrganizers} onChange={(e) => setProfile({ ...profile, hideProfileFromNonCampOrganizers: e.target.checked })} />
                Restrict profile visibility strictly to organizers of camps I register for
              </label>
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]">
              Save Changes
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="lg:col-span-5 bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-4 h-fit">
            <h2 className="font-display text-lg font-bold text-[#4A0815]">Change Password</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
              <input type="password" required value={curPwd} onChange={(e) => setCurPwd(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
              <input type="password" required minLength={8} value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
              <input type="password" required value={confPwd} onChange={(e) => setConfPwd(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-md bg-[#4A0815] text-white text-sm font-semibold hover:bg-[#2B040D]">
              Update Password
            </button>
          </form>
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateComplaint} className="lg:col-span-5 bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-4 h-fit">
            <h1 className="font-display text-xl font-bold text-[#4A0815]">Submit a Complaint or Inquiry</h1>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select value={cmpCategory} onChange={(e) => setCmpCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option>Camp Scheduling</option>
                <option>Registration Issue</option>
                <option>Organizer Conduct</option>
                <option>Privacy Concern</option>
                <option>General Inquiry</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <input required value={cmpSubject} onChange={(e) => setCmpSubject(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
              <textarea required minLength={10} rows={4} value={cmpDesc} onChange={(e) => setCmpDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-md bg-[#4A0815] text-white text-sm font-semibold hover:bg-[#2B040D]">
              Submit Case
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#F4C8D6] rounded-lg p-6">
            <h2 className="font-display text-lg font-bold text-[#4A0815] mb-4">My Support Tickets</h2>
            {complaints.length === 0 ? (
              <p className="text-sm text-slate-500">You have not submitted any complaints or inquiries.</p>
            ) : (
              <div className="divide-y divide-[#F8D7E2]">
                {complaints.map((c) => (
                  <div key={c.id} className="py-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{c.subject}</div>
                        <div className="text-xs text-slate-500">{c.category} · {c.createdAt.slice(0, 10)}</div>
                      </div>
                      <StatusTag status={c.status} />
                    </div>
                    <p className="text-sm text-slate-600 mt-2">{c.description}</p>
                    {c.resolutionNotes && (
                      <div className="mt-2 p-2.5 rounded bg-slate-50 border border-[#F4C8D6] text-xs text-slate-700">
                        <span className="font-semibold">Admin resolution:</span> {c.resolutionNotes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register Modal */}
      <Modal open={Boolean(registerModalCamp)} title="Confirm Camp Registration" onClose={() => setRegisterModalCamp(null)}>
        {registerModalCamp && (
          <form onSubmit={handleRegisterCamp} className="space-y-4 text-sm">
            <div>
              <div className="font-semibold text-[#4A0815] text-base">{registerModalCamp.title}</div>
              <div className="text-xs text-slate-500 mt-1">
                {registerModalCamp.campDate} · {registerModalCamp.startTime}–{registerModalCamp.endTime} · {registerModalCamp.venueName}, {registerModalCamp.city}
              </div>
            </div>
            {registerModalCamp.donorInstructions && (
              <div className="p-3 rounded-md bg-slate-50 border border-[#F4C8D6] text-xs text-slate-700">
                <span className="font-semibold">Organizer instructions:</span> {registerModalCamp.donorInstructions}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Optional note for organizer</label>
              <textarea rows={2} value={registerNotes} onChange={(e) => setRegisterNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="Preferred arrival window, etc." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRegisterModalCamp(null)} className="px-4 py-2 rounded-md border border-slate-300 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]">Submit Registration</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel Registration Modal */}
      <Modal open={Boolean(cancelReg)} title="Cancel Registration" onClose={() => setCancelReg(null)}>
        {cancelReg && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Cancel your registration <span className="font-mono font-semibold">{cancelReg.registrationCode}</span> for <strong>{cancelReg.campTitle}</strong>? Your slot will be released for other donors.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelReg(null)} className="px-4 py-2 rounded-md border border-slate-300">Keep Registration</button>
              <button type="button" onClick={handleCancelRegistration} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white font-semibold">Yes, Cancel</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Emergency Response Modal */}
      <Modal open={Boolean(respondEmg)} title="Voluntary Emergency Availability" onClose={() => setRespondEmg(null)}>
        {respondEmg && (
          <div className="space-y-4 text-sm">
            <div className="text-slate-700">
              <strong className="text-[#7A0C18] font-mono">{respondEmg.requiredBloodGroup}</strong> · {respondEmg.organizationName}, {respondEmg.city}
            </div>
            <p className="text-xs text-slate-600">{respondEmg.contactInstructions}</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Optional availability note</label>
              <textarea rows={3} value={availNote} onChange={(e) => setAvailNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="E.g., Available tomorrow morning. Do not include sensitive details." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              {respondEmg.myResponseStatus === 'VOLUNTEERED' && (
                <button type="button" onClick={() => handleEmergencyRespond(true)} className="px-4 py-2 rounded-md border border-[#7A0C18] text-[#7A0C18] font-semibold">Withdraw</button>
              )}
              <button type="button" onClick={() => handleEmergencyRespond(false)} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white font-semibold">
                {respondEmg.myResponseStatus === 'VOLUNTEERED' ? 'Update Note' : 'Confirm Availability'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardShell>
  );
}
