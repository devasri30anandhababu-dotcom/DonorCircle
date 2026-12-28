import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  CalendarDays,
  Users,
  Siren,
  BarChart3,
  Bell,
} from 'lucide-react';
import type {
  AuthUser,
  DonationCamp,
  CampRegistration,
  EmergencyRequest,
  ActivityItem,
  NotificationItem,
} from '../types.ts';
import { apiRequest } from '../api.ts';
import { DashboardShell, type NavItem } from '../components/DashboardShell.tsx';
import { StatTile, StatusTag, EmptyState, Modal, SvgColumnChart } from '../components/ui.tsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function OrganizerDashboard({
  user,
  onLogout,
  onHome,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onHome: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState('overview');

  const [overview, setOverview] = useState<{
    totalCamps: number;
    upcomingCamps: number;
    completedCamps: number;
    totalRegistrations: number;
    approvedRegistrations: number;
    pendingRegistrations: number;
    completedDonations: number;
    recentActivity: ActivityItem[];
  } | null>(null);

  const [camps, setCamps] = useState<DonationCamp[]>([]);
  const [registrations, setRegistrations] = useState<CampRegistration[]>([]);
  const [regCampFilter, setRegCampFilter] = useState('');
  const [regStatusFilter, setRegStatusFilter] = useState('');

  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [reports, setReports] = useState<{
    summary: Record<string, number>;
    campWise: Array<{
      id: number;
      title: string;
      campDate: string;
      city: string;
      status: string;
      maxCapacity: number;
      totalRegistrations: number;
      approvedCount: number;
      attendedCount: number;
      completedCount: number;
    }>;
  } | null>(null);

  // Create/Edit camp form state
  const emptyCampForm = {
    title: '',
    description: '',
    campDate: '',
    startTime: '09:00',
    endTime: '15:00',
    venueName: '',
    fullAddress: '',
    city: '',
    maxCapacity: '50',
    requiredBloodGroups: 'All Blood Groups',
    contactInfo: user.email,
    donorInstructions: '',
  };
  const [campForm, setCampForm] = useState(emptyCampForm);
  const [editingCamp, setEditingCamp] = useState<DonationCamp | null>(null);
  const [cancelCamp, setCancelCamp] = useState<DonationCamp | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Reject / Complete Donation modals
  const [rejectReg, setRejectReg] = useState<CampRegistration | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [completeReg, setCompleteReg] = useState<CampRegistration | null>(null);
  const [donationDate, setDonationDate] = useState(new Date().toISOString().slice(0, 10));
  const [screeningOutcome, setScreeningOutcome] = useState('Cleared by on-site medical officer');
  const [completionStatus, setCompletionStatus] = useState<'COMPLETED' | 'DEFERRED' | 'CANCELLED'>('COMPLETED');
  const [medicalNotes, setMedicalNotes] = useState('');

  // Emergency create form
  const [emgForm, setEmgForm] = useState({
    organizationName: user.organizationName || '',
    requiredBloodGroup: 'O-',
    unitsNeeded: '2',
    city: '',
    requiredDate: '',
    urgency: 'HIGH',
    contactInstructions: '',
    clinicalReference: '',
  });

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<typeof overview>('/api/organizer/overview');
      setOverview(data);
    } catch {
      onNotify('error', 'Unable to load organizer overview.');
    }
  }, [onNotify]);

  const loadCamps = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: DonationCamp[] }>('/api/organizer/camps');
      setCamps(res.items);
    } catch {
      onNotify('error', 'Unable to load camps.');
    }
  }, [onNotify]);

  const loadRegistrations = useCallback(async () => {
    try {
      const q = new URLSearchParams();
      if (regCampFilter) q.set('campId', regCampFilter);
      if (regStatusFilter) q.set('status', regStatusFilter);
      const res = await apiRequest<{ items: CampRegistration[] }>(`/api/organizer/registrations?${q.toString()}`);
      setRegistrations(res.items);
    } catch {
      onNotify('error', 'Unable to load registrations.');
    }
  }, [regCampFilter, regStatusFilter, onNotify]);

  const loadEmergencies = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: EmergencyRequest[] }>('/api/organizer/emergency-requests');
      setEmergencies(res.items);
    } catch {
      onNotify('error', 'Unable to load emergency requests.');
    }
  }, [onNotify]);

  const loadReports = useCallback(async () => {
    try {
      const res = await apiRequest<typeof reports>('/api/organizer/reports');
      setReports(res);
    } catch {
      onNotify('error', 'Unable to load organizer reports.');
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

  useEffect(() => {
    void loadNotifications();
    if (tab === 'overview') void loadOverview();
    if (tab === 'camps' || tab === 'registrations') void loadCamps();
    if (tab === 'registrations') void loadRegistrations();
    if (tab === 'emergencies') void loadEmergencies();
    if (tab === 'reports') void loadReports();
  }, [tab, loadOverview, loadCamps, loadRegistrations, loadEmergencies, loadReports, loadNotifications]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'create-camp', label: 'Create Camp', icon: PlusCircle },
    { id: 'camps', label: 'Manage Camps', icon: CalendarDays },
    { id: 'registrations', label: 'Registrations', icon: Users, badge: overview?.pendingRegistrations },
    { id: 'emergencies', label: 'Emergency Requests', icon: Siren },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
  ];

  const handleCreateCamp = async (submitForApproval: boolean) => {
    try {
      const res = await apiRequest<{ message: string }>('/api/organizer/camps', {
        method: 'POST',
        body: JSON.stringify({
          ...campForm,
          maxCapacity: Number.parseInt(campForm.maxCapacity, 10),
          submitForApproval,
        }),
      });
      onNotify('success', res.message);
      setCampForm(emptyCampForm);
      setTab('camps');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create camp.');
    }
  };

  const handleUpdateCamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCamp) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/organizer/camps/${editingCamp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...campForm,
          maxCapacity: Number.parseInt(campForm.maxCapacity, 10),
        }),
      });
      onNotify('success', res.message);
      setEditingCamp(null);
      setCampForm(emptyCampForm);
      void loadCamps();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update camp.');
    }
  };

  const handleCancelCamp = async () => {
    if (!cancelCamp) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/organizer/camps/${cancelCamp.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      onNotify('success', res.message);
      setCancelCamp(null);
      setCancelReason('');
      void loadCamps();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to cancel camp.');
    }
  };

  const handleApproveReg = async (regId: number) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/organizer/registrations/${regId}/approve`, { method: 'POST' });
      onNotify('success', res.message);
      void loadRegistrations();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to approve.');
    }
  };

  const handleRejectReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReg) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/organizer/registrations/${rejectReg.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason }),
      });
      onNotify('success', res.message);
      setRejectReg(null);
      setRejectReason('');
      void loadRegistrations();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to reject.');
    }
  };

  const handleToggleAttendance = async (reg: CampRegistration) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/organizer/registrations/${reg.id}/attendance`, {
        method: 'POST',
        body: JSON.stringify({ attended: !reg.attendanceMarked }),
      });
      onNotify('success', res.message);
      void loadRegistrations();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update attendance.');
    }
  };

  const handleCompleteDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeReg) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/organizer/registrations/${completeReg.id}/complete-donation`,
        {
          method: 'POST',
          body: JSON.stringify({
            donationDate,
            screeningOutcome,
            completionStatus,
            medicalNotes,
          }),
        }
      );
      onNotify('success', res.message);
      setCompleteReg(null);
      setMedicalNotes('');
      void loadRegistrations();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to record donation.');
    }
  };

  const handleCreateEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/organizer/emergency-requests', {
        method: 'POST',
        body: JSON.stringify({
          ...emgForm,
          unitsNeeded: Number.parseInt(emgForm.unitsNeeded, 10),
        }),
      });
      onNotify('success', res.message);
      setEmgForm({ ...emgForm, city: '', requiredDate: '', contactInstructions: '', clinicalReference: '' });
      void loadEmergencies();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit emergency request.');
    }
  };

  const openEditCamp = (camp: DonationCamp) => {
    setEditingCamp(camp);
    setCampForm({
      title: camp.title,
      description: camp.description,
      campDate: camp.campDate,
      startTime: camp.startTime,
      endTime: camp.endTime,
      venueName: camp.venueName,
      fullAddress: camp.fullAddress,
      city: camp.city,
      maxCapacity: String(camp.maxCapacity),
      requiredBloodGroups: camp.requiredBloodGroups || '',
      contactInfo: camp.contactInfo,
      donorInstructions: camp.donorInstructions || '',
    });
  };

  return (
    <DashboardShell
      user={user}
      roleLabel="Camp Organizer"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={onLogout}
      onHome={onHome}
      headerAction={
        <button
          type="button"
          onClick={() => setTab('create-camp')}
          className="px-3.5 py-2 rounded-md bg-[#7A0C18] text-white text-xs font-semibold hover:bg-[#520710] whitespace-nowrap shrink-0"
        >
          New Donation Camp
        </button>
      }
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">
              {user.organizationName || user.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage your donation camps, review donor registrations, and log medically confirmed completions.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile label="Total Camps Created" value={overview?.totalCamps ?? '—'} note={`${overview?.upcomingCamps ?? 0} upcoming`} />
            <StatTile label="Total Registrations" value={overview?.totalRegistrations ?? '—'} note={`${overview?.pendingRegistrations ?? 0} pending review`} />
            <StatTile label="Approved Registrations" value={overview?.approvedRegistrations ?? '—'} note="Reserved slots" />
            <StatTile label="Completed Donations" value={overview?.completedDonations ?? '—'} note="Medically recorded" />
          </div>

          <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#4A0815] mb-3">Recent Activities</h2>
            {!overview?.recentActivity.length ? (
              <p className="text-sm text-slate-500 py-4">No recent activity yet.</p>
            ) : (
              <div className="divide-y divide-rose-100">
                {overview.recentActivity.map((a) => (
                  <div key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-medium text-slate-900">{a.action.replace(/_/g, ' ')}</span>
                      {a.details ? <span className="text-slate-600"> — {a.details}</span> : null}
                    </div>
                    <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">{a.createdAt.slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'create-camp' && (
        <div className="max-w-3xl bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Create Donation Camp</h1>
            <p className="mt-1 text-sm text-slate-600">
              All new camps must be reviewed and approved by the Administrator before appearing publicly.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Camp Title</label>
              <input value={campForm.title} onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="e.g., Central Civic Hall Voluntary Drive" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea rows={3} value={campForm.description} onChange={(e) => setCampForm({ ...campForm, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Camp Date</label>
              <input type="date" value={campForm.campDate} onChange={(e) => setCampForm({ ...campForm, campDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                <input type="time" value={campForm.startTime} onChange={(e) => setCampForm({ ...campForm, startTime: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
                <input type="time" value={campForm.endTime} onChange={(e) => setCampForm({ ...campForm, endTime: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Venue Name</label>
              <input value={campForm.venueName} onChange={(e) => setCampForm({ ...campForm, venueName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input value={campForm.city} onChange={(e) => setCampForm({ ...campForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Address</label>
              <input value={campForm.fullAddress} onChange={(e) => setCampForm({ ...campForm, fullAddress: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Maximum Donor Capacity</label>
              <input type="number" min={5} max={1000} value={campForm.maxCapacity} onChange={(e) => setCampForm({ ...campForm, maxCapacity: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority Blood Groups (Optional)</label>
              <input value={campForm.requiredBloodGroups} onChange={(e) => setCampForm({ ...campForm, requiredBloodGroups: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Information</label>
              <input value={campForm.contactInfo} onChange={(e) => setCampForm({ ...campForm, contactInfo: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Instructions for Donors</label>
              <textarea rows={2} value={campForm.donorInstructions} onChange={(e) => setCampForm({ ...campForm, donorInstructions: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button type="button" onClick={() => handleCreateCamp(true)} className="px-5 py-2.5 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]">
              Submit for Approval
            </button>
            <button type="button" onClick={() => handleCreateCamp(false)} className="px-5 py-2.5 rounded-md border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50">
              Save as Draft
            </button>
          </div>
        </div>
      )}

      {tab === 'camps' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Manage Camps</h1>
            <button type="button" onClick={() => setTab('create-camp')} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-xs font-semibold">
              + Create Camp
            </button>
          </div>
          {camps.length === 0 ? (
            <EmptyState title="No camps created yet" description="Create your first community donation camp to submit it for review." />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Camp</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3 text-right">Capacity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F8D7E2]">
                  {camps.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{c.title}</div>
                        <div className="text-xs text-slate-500">{c.venueName}, {c.city}</div>
                        {c.reviewReason && <div className="text-xs text-[#7A0C18] mt-0.5">Note: {c.reviewReason}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {c.campDate}<br />{c.startTime}–{c.endTime}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {c.registeredCount} / {c.maxCapacity}
                      </td>
                      <td className="px-4 py-3"><StatusTag status={c.status} /></td>
                      <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                        <button type="button" onClick={() => { setRegCampFilter(String(c.id)); setTab('registrations'); }} className="text-xs font-semibold text-[#4A0815] hover:underline">
                          Donors
                        </button>
                        {!['CANCELLED', 'COMPLETED'].includes(c.status) && (
                          <>
                            <button type="button" onClick={() => openEditCamp(c)} className="text-xs font-semibold text-slate-700 hover:underline">Edit</button>
                            {['DRAFT', 'REJECTED'].includes(c.status) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await apiRequest<{ message: string }>(`/api/organizer/camps/${c.id}/submit`, { method: 'POST' });
                                    onNotify('success', res.message);
                                    void loadCamps();
                                  } catch (err) {
                                    onNotify('error', err instanceof Error ? err.message : 'Submit failed.');
                                  }
                                }}
                                className="text-xs font-semibold text-emerald-700 hover:underline"
                              >
                                Submit
                              </button>
                            )}
                            <button type="button" onClick={() => setCancelCamp(c)} className="text-xs font-semibold text-[#7A0C18] hover:underline">Cancel</button>
                          </>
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

      {tab === 'registrations' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">Manage Camp Registrations</h1>
              <p className="mt-1 text-sm text-slate-600">
                Review registrations for your own camps only. Medical screening and eligibility belong to qualified medical personnel.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={regCampFilter} onChange={(e) => setRegCampFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="">All my camps</option>
                {camps.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <select value={regStatusFilter} onChange={(e) => setRegStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="COMPLETED">Completed</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>

          {registrations.length === 0 ? (
            <EmptyState title="No donor registrations found" description="Registrations submitted for your approved camps will appear here." />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Reg. ID</th>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">Blood Group</th>
                    <th className="px-4 py-3">Camp</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F8D7E2]">
                  {registrations.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">{r.registrationCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.donorName}</div>
                        <div className="text-xs text-slate-500">{r.donorCity}</div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#7A0C18]">{r.donorBloodGroup}</td>
                      <td className="px-4 py-3 text-xs text-slate-700">{r.campTitle}<div className="font-mono text-slate-500">{r.campDate}</div></td>
                      <td className="px-4 py-3">
                        {['APPROVED', 'COMPLETED'].includes(r.status) ? (
                          <button
                            type="button"
                            onClick={() => handleToggleAttendance(r)}
                            className={`text-xs font-semibold ${r.attendanceMarked ? 'text-emerald-700' : 'text-slate-500'} hover:underline`}
                          >
                            {r.attendanceMarked ? 'Attended' : 'Mark Attended'}
                          </button>
                        ) : <span className="text-xs text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3"><StatusTag status={r.status} /></td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {r.status === 'PENDING' && (
                          <>
                            <button type="button" onClick={() => handleApproveReg(r.id)} className="text-xs font-semibold text-emerald-700 hover:underline">Approve</button>
                            <button type="button" onClick={() => setRejectReg(r)} className="text-xs font-semibold text-[#7A0C18] hover:underline">Reject</button>
                          </>
                        )}
                        {r.status === 'APPROVED' && (
                          <button type="button" onClick={() => setCompleteReg(r)} className="px-2.5 py-1 rounded bg-[#4A0815] text-white text-xs font-semibold hover:bg-[#2B040D]">
                            Record Donation
                          </button>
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

      {tab === 'emergencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateEmergency} className="lg:col-span-5 bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-4 h-fit">
            <h1 className="font-display text-lg font-bold text-[#4A0815]">Submit Emergency Request</h1>
            <p className="text-xs text-slate-500">Requests are published only after Administrator verification.</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hospital / Organization Name</label>
              <input required value={emgForm.organizationName} onChange={(e) => setEmgForm({ ...emgForm, organizationName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
                <select value={emgForm.requiredBloodGroup} onChange={(e) => setEmgForm({ ...emgForm, requiredBloodGroup: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                  {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Units Needed</label>
                <input type="number" min={1} max={50} required value={emgForm.unitsNeeded} onChange={(e) => setEmgForm({ ...emgForm, unitsNeeded: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input required value={emgForm.city} onChange={(e) => setEmgForm({ ...emgForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Required Date</label>
                <input type="date" required value={emgForm.requiredDate} onChange={(e) => setEmgForm({ ...emgForm, requiredDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Urgency</label>
                <select value={emgForm.urgency} onChange={(e) => setEmgForm({ ...emgForm, urgency: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                  <option value="STANDARD">Standard</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Reference</label>
                <input value={emgForm.clinicalReference} onChange={(e) => setEmgForm({ ...emgForm, clinicalReference: e.target.value })} placeholder="Hospital Ref ID" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact / Coordination Instructions</label>
              <textarea rows={3} required minLength={10} value={emgForm.contactInstructions} onChange={(e) => setEmgForm({ ...emgForm, contactInstructions: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]">
              Submit for Admin Verification
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#F4C8D6] rounded-lg p-6">
            <h2 className="font-display text-lg font-bold text-[#4A0815] mb-4">My Submitted Emergency Requests</h2>
            {emergencies.length === 0 ? (
              <p className="text-sm text-slate-500">No emergency requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-[#F8D7E2]">
                {emergencies.map((e) => (
                  <div key={e.id} className="py-4 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        <span className="font-mono text-[#7A0C18] mr-2">{e.requiredBloodGroup}</span>
                        {e.organizationName} ({e.unitsNeeded} units)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{e.city} · Needed by {e.requiredDate} · {e.responseCount} voluntary responses</div>
                      {e.reviewNotes && <div className="text-xs text-slate-600 mt-1">Admin note: {e.reviewNotes}</div>}
                    </div>
                    <StatusTag status={e.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <h1 className="font-display text-2xl font-bold text-[#4A0815]">Organizer Performance Reports</h1>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <StatTile label="Camps" value={reports?.summary.totalCamps ?? '—'} />
            <StatTile label="Registrations" value={reports?.summary.totalRegistrations ?? '—'} />
            <StatTile label="Approved" value={reports?.summary.approvedRegistrations ?? '—'} />
            <StatTile label="Rejected" value={reports?.summary.rejectedRegistrations ?? '—'} />
            <StatTile label="Attendance" value={reports?.summary.attendance ?? '—'} />
            <StatTile label="Completed" value={reports?.summary.completedDonations ?? '—'} />
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
            <h2 className="text-base font-semibold text-[#4A0815] mb-4">Completed Donations per Camp</h2>
            <SvgColumnChart
              color="#7A0C18"
              data={(reports?.campWise ?? []).map((c) => ({ label: c.title.slice(0, 14), value: c.completedCount }))}
            />
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Camp</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Capacity</th>
                  <th className="px-4 py-3 text-right">Registered</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Attended</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {(reports?.campWise ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.title}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{c.campDate}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{c.maxCapacity}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{c.totalRegistrations}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{c.approvedCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{c.attendedCount}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#7A0C18]">{c.completedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#4A0815]">Notifications</h1>
          {notifications.length === 0 ? (
            <EmptyState title="No notifications" description="Camp review updates and donor registrations appear here." />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg divide-y divide-[#F8D7E2]">
              {notifications.map((n) => (
                <div key={n.id} className={`p-4 ${n.isRead ? 'bg-white' : 'bg-[#FFE4EC]/50'}`}>
                  <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                  <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                  <div className="text-xs font-mono text-slate-400 mt-1 tabular-nums">{n.createdAt.slice(0, 16)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Camp Modal */}
      <Modal open={Boolean(editingCamp)} title="Edit Donation Camp" onClose={() => setEditingCamp(null)} wide>
        {editingCamp && (
          <form onSubmit={handleUpdateCamp} className="space-y-4 text-sm">
            {editingCamp.status === 'APPROVED' && (
              <div className="p-3 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Note: Changing date, time, venue, address, or city on an approved camp will automatically send it back for Admin re-approval and notify registered donors.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Camp Title</label>
                <input required value={campForm.title} onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Camp Date</label>
                <input type="date" required value={campForm.campDate} onChange={(e) => setCampForm({ ...campForm, campDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="time" required value={campForm.startTime} onChange={(e) => setCampForm({ ...campForm, startTime: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-md" />
                <input type="time" required value={campForm.endTime} onChange={(e) => setCampForm({ ...campForm, endTime: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Venue Name</label>
                <input required value={campForm.venueName} onChange={(e) => setCampForm({ ...campForm, venueName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input required value={campForm.city} onChange={(e) => setCampForm({ ...campForm, city: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Address</label>
                <input required value={campForm.fullAddress} onChange={(e) => setCampForm({ ...campForm, fullAddress: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Capacity</label>
                <input type="number" min={5} max={1000} required value={campForm.maxCapacity} onChange={(e) => setCampForm({ ...campForm, maxCapacity: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contact Info</label>
                <input required value={campForm.contactInfo} onChange={(e) => setCampForm({ ...campForm, contactInfo: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingCamp(null)} className="px-4 py-2 rounded-md border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#4A0815] text-white font-semibold">Save Changes</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel Camp Modal */}
      <Modal open={Boolean(cancelCamp)} title="Cancel Donation Camp" onClose={() => setCancelCamp(null)}>
        {cancelCamp && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">Cancel <strong>{cancelCamp.title}</strong> and notify all registered donors?</p>
            <textarea rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason for cancellation" className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelCamp(null)} className="px-4 py-2 rounded-md border border-slate-300">Keep Camp</button>
              <button type="button" onClick={handleCancelCamp} className="px-4 py-2 rounded-md bg-[#7A0C18] text-white font-semibold">Cancel Camp</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Registration Modal */}
      <Modal open={Boolean(rejectReg)} title="Reject Registration" onClose={() => setRejectReg(null)}>
        {rejectReg && (
          <form onSubmit={handleRejectReg} className="space-y-4 text-sm">
            <p className="text-slate-700">Provide a reason for rejecting <strong>{rejectReg.donorName}</strong> ({rejectReg.registrationCode}).</p>
            <textarea required minLength={4} rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectReg(null)} className="px-4 py-2 rounded-md border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#7A0C18] text-white font-semibold">Confirm Rejection</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Record Donation Completion Modal */}
      <Modal open={Boolean(completeReg)} title="Record Donation Completion" onClose={() => setCompleteReg(null)}>
        {completeReg && (
          <form onSubmit={handleCompleteDonation} className="space-y-4 text-sm">
            <div className="p-3 rounded bg-slate-50 border border-[#F4C8D6] text-xs text-slate-700">
              Registration: <strong className="font-mono">{completeReg.registrationCode}</strong> · Camp ID #{completeReg.campId} · Donor: <strong>{completeReg.donorName}</strong>.
              Medical screening and final eligibility decisions belong exclusively to qualified medical professionals.
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Donation Date</label>
                <input type="date" required value={donationDate} onChange={(e) => setDonationDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Completion Status</label>
                <select value={completionStatus} onChange={(e) => setCompletionStatus(e.target.value as 'COMPLETED' | 'DEFERRED' | 'CANCELLED')} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                  <option value="COMPLETED">Completed</option>
                  <option value="DEFERRED">Deferred by Medical Staff</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Screening Outcome (Medical Personnel)</label>
              <input required minLength={4} value={screeningOutcome} onChange={(e) => setScreeningOutcome(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Optional Notes</label>
              <textarea rows={2} value={medicalNotes} onChange={(e) => setMedicalNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCompleteReg(null)} className="px-4 py-2 rounded-md border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#4A0815] text-white font-semibold">Save Record</button>
            </div>
          </form>
        )}
      </Modal>
    </DashboardShell>
  );
}
