import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarDays,
  Siren,
  MessageSquareWarning,
  BarChart3,
  History,
} from 'lucide-react';
import type {
  AuthUser,
  DonationCamp,
  EmergencyRequest,
  ComplaintItem,
  ActivityItem,
  CampRegistration,
} from '../types.ts';
import { apiRequest } from '../api.ts';
import { DashboardShell, type NavItem } from '../components/DashboardShell.tsx';
import {
  StatTile,
  StatusTag,
  EmptyState,
  Modal,
  Pagination,
  HorizontalBarList,
  SvgColumnChart,
} from '../components/ui.tsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

interface AdminDonorRow {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string;
  accountStatus: string;
  bloodGroup: string;
  city: string;
  area: string;
  registrationCount: number;
  donationCount: number;
  createdAt: string;
}

interface AdminOrganizerRow {
  id: number;
  email: string;
  mobileNumber: string;
  accountStatus: string;
  organizationName: string;
  contactPerson: string;
  organizationType: string;
  licenseReference: string | null;
  city: string;
  address: string;
  verificationStatus: string;
  verificationNotes: string | null;
  campCount: number;
  completedDonations: number;
  createdAt: string;
}

export function AdminDashboard({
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
    totalDonors: number;
    totalOrganizers: number;
    pendingOrganizers: number;
    totalCamps: number;
    pendingCamps: number;
    upcomingCamps: number;
    completedCamps: number;
    totalRegistrations: number;
    completedDonations: number;
    activeEmergencyRequests: number;
    pendingEmergencyRequests: number;
    openComplaints: number;
  } | null>(null);

  // Donors
  const [donors, setDonors] = useState<AdminDonorRow[]>([]);
  const [donorSearch, setDonorSearch] = useState('');
  const [donorBg, setDonorBg] = useState('');
  const [donorCity, setDonorCity] = useState('');

  // Organizers
  const [organizers, setOrganizers] = useState<AdminOrganizerRow[]>([]);
  const [orgFilter, setOrgFilter] = useState('');
  const [reasonModal, setReasonModal] = useState<{
    title: string;
    label: string;
    requireReason: boolean;
    onConfirm: (reason: string) => Promise<void>;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  // Camps
  const [camps, setCamps] = useState<DonationCamp[]>([]);
  const [campStatusFilter, setCampStatusFilter] = useState('');
  const [campRegsModal, setCampRegsModal] = useState<{ camp: DonationCamp; items: CampRegistration[] } | null>(null);

  // Emergencies
  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [newEmg, setNewEmg] = useState({
    organizationName: '',
    requiredBloodGroup: 'O-',
    unitsNeeded: '2',
    city: '',
    requiredDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
    urgency: 'CRITICAL',
    contactInstructions: '',
    clinicalReference: '',
  });

  // Complaints
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [cmpFilter, setCmpFilter] = useState('');
  const [activeCmp, setActiveCmp] = useState<ComplaintItem | null>(null);
  const [cmpStatus, setCmpStatus] = useState<'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED'>('IN_PROGRESS');
  const [cmpNotes, setCmpNotes] = useState('');

  // Reports
  const [reports, setReports] = useState<{
    bloodGroups: Array<{ label: string; value: number }>;
    cityDonors: Array<{ label: string; value: number }>;
    monthlyDonations: Array<{ label: string; value: number }>;
    campRegistrations: Array<{ label: string; city: string; capacity: number; registrations: number; completed: number }>;
    organizerPerformance: Array<{ name: string; city: string; status: string; camps: number; registrations: number; completed: number }>;
    emergencyStats: Array<{ label: string; value: number }>;
  } | null>(null);

  // Activity
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [actFilter, setActFilter] = useState('');
  const [actPage, setActPage] = useState(1);
  const [actTotalPages, setActTotalPages] = useState(1);

  const loadOverview = useCallback(async () => {
    try {
      setOverview(await apiRequest<typeof overview>('/api/admin/overview'));
    } catch {
      onNotify('error', 'Failed to load admin overview.');
    }
  }, [onNotify]);

  const loadDonors = useCallback(async () => {
    try {
      const q = new URLSearchParams();
      if (donorSearch.trim()) q.set('search', donorSearch.trim());
      if (donorBg) q.set('bloodGroup', donorBg);
      if (donorCity.trim()) q.set('city', donorCity.trim());
      const res = await apiRequest<{ items: AdminDonorRow[] }>(`/api/admin/donors?${q.toString()}`);
      setDonors(res.items);
    } catch {
      onNotify('error', 'Failed to load donors.');
    }
  }, [donorSearch, donorBg, donorCity, onNotify]);

  const loadOrganizers = useCallback(async () => {
    try {
      const q = orgFilter ? `?status=${orgFilter}` : '';
      const res = await apiRequest<{ items: AdminOrganizerRow[] }>(`/api/admin/organizers${q}`);
      setOrganizers(res.items);
    } catch {
      onNotify('error', 'Failed to load organizers.');
    }
  }, [orgFilter, onNotify]);

  const loadCamps = useCallback(async () => {
    try {
      const q = campStatusFilter ? `?status=${campStatusFilter}` : '';
      const res = await apiRequest<{ items: DonationCamp[] }>(`/api/admin/camps${q}`);
      setCamps(res.items);
    } catch {
      onNotify('error', 'Failed to load camps.');
    }
  }, [campStatusFilter, onNotify]);

  const loadEmergencies = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: EmergencyRequest[] }>('/api/admin/emergency-requests');
      setEmergencies(res.items);
    } catch {
      onNotify('error', 'Failed to load emergency requests.');
    }
  }, [onNotify]);

  const loadComplaints = useCallback(async () => {
    try {
      const q = cmpFilter ? `?status=${cmpFilter}` : '';
      const res = await apiRequest<{ items: ComplaintItem[] }>(`/api/admin/complaints${q}`);
      setComplaints(res.items);
    } catch {
      onNotify('error', 'Failed to load complaints.');
    }
  }, [cmpFilter, onNotify]);

  const loadReports = useCallback(async () => {
    try {
      setReports(await apiRequest<typeof reports>('/api/admin/reports'));
    } catch {
      onNotify('error', 'Failed to load reports.');
    }
  }, [onNotify]);

  const loadActivity = useCallback(async () => {
    try {
      const q = new URLSearchParams({ page: String(actPage) });
      if (actFilter.trim()) q.set('action', actFilter.trim());
      const res = await apiRequest<{ items: ActivityItem[]; totalPages: number }>(`/api/admin/activity?${q.toString()}`);
      setActivities(res.items);
      setActTotalPages(res.totalPages);
    } catch {
      onNotify('error', 'Failed to load activity history.');
    }
  }, [actPage, actFilter, onNotify]);

  useEffect(() => {
    void loadOverview();
    if (tab === 'donors') void loadDonors();
    if (tab === 'organizers') void loadOrganizers();
    if (tab === 'camps') void loadCamps();
    if (tab === 'emergencies') void loadEmergencies();
    if (tab === 'complaints') void loadComplaints();
    if (tab === 'reports') void loadReports();
    if (tab === 'activity') void loadActivity();
  }, [tab, loadOverview, loadDonors, loadOrganizers, loadCamps, loadEmergencies, loadComplaints, loadReports, loadActivity]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'donors', label: 'Donors', icon: Users },
    { id: 'organizers', label: 'Organizers', icon: Building2, badge: overview?.pendingOrganizers },
    { id: 'camps', label: 'Camps', icon: CalendarDays, badge: overview?.pendingCamps },
    { id: 'emergencies', label: 'Emergency Requests', icon: Siren, badge: overview?.pendingEmergencyRequests },
    { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning, badge: overview?.openComplaints },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'activity', label: 'Activity History', icon: History },
  ];

  const handleDonorStatus = async (donorId: number, status: 'ACTIVE' | 'INACTIVE') => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/donors/${donorId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', res.message);
      void loadDonors();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const runOrganizerAction = async (id: number, action: string, reason = '') => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/organizers/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      onNotify('success', res.message);
      void loadOrganizers();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Organizer update failed.');
    }
  };

  const runCampAction = async (id: number, action: string, reason = '') => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/camps/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      onNotify('success', res.message);
      void loadCamps();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Camp update failed.');
    }
  };

  const handleOpenCampRegs = async (camp: DonationCamp) => {
    try {
      const res = await apiRequest<{ items: CampRegistration[] }>(`/api/admin/camps/${camp.id}/registrations`);
      setCampRegsModal({ camp, items: res.items });
    } catch {
      onNotify('error', 'Failed to load camp registrations.');
    }
  };

  const handleCreateAdminEmg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/emergency-requests', {
        method: 'POST',
        body: JSON.stringify({ ...newEmg, unitsNeeded: Number.parseInt(newEmg.unitsNeeded, 10) }),
      });
      onNotify('success', res.message);
      setNewEmg({ ...newEmg, organizationName: '', city: '', contactInstructions: '', clinicalReference: '' });
      void loadEmergencies();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to publish request.');
    }
  };

  const handleUpdateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmp) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/complaints/${activeCmp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: cmpStatus, resolutionNotes: cmpNotes }),
      });
      onNotify('success', res.message);
      setActiveCmp(null);
      setCmpNotes('');
      void loadComplaints();
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <DashboardShell
      user={user}
      roleLabel="Administrator"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={onLogout}
      onHome={onHome}
      headerAction={
        <button
          type="button"
          onClick={() => setTab('reports')}
          className="px-3.5 py-2 rounded-md bg-[#4A0815] text-white text-xs font-semibold hover:bg-[#2B040D] whitespace-nowrap shrink-0"
        >
          View Analytics
        </button>
      }
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Platform Governance Overview</h1>
            <p className="mt-1 text-sm text-slate-600">Real-time database statistics across donors, organizers, camps, and emergency requests.</p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatTile label="Total Donors" value={overview?.totalDonors ?? '—'} />
            <StatTile label="Total Organizers" value={overview?.totalOrganizers ?? '—'} note={`${overview?.pendingOrganizers ?? 0} pending approval`} />
            <StatTile label="Total Camps" value={overview?.totalCamps ?? '—'} note={`${overview?.pendingCamps ?? 0} pending review`} />
            <StatTile label="Completed Donations" value={overview?.completedDonations ?? '—'} note={`${overview?.totalRegistrations ?? 0} total registrations`} />
            <StatTile label="Active Emergencies" value={overview?.activeEmergencyRequests ?? '—'} note={`${overview?.pendingEmergencyRequests ?? 0} awaiting verification`} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <button
              type="button"
              onClick={() => setTab('organizers')}
              className="text-left bg-white border border-[#F4C8D6] rounded-lg p-5 hover:border-[#7A0C18] transition-colors"
            >
              <div className="text-xs font-medium text-slate-500">Organizer Approvals Queue</div>
              <div className="mt-1.5 font-display text-2xl font-bold text-[#7A0C18] tabular-nums">{overview?.pendingOrganizers ?? 0}</div>
              <div className="mt-2 text-xs font-semibold text-[#4A0815]">Review applications →</div>
            </button>
            <button
              type="button"
              onClick={() => setTab('camps')}
              className="text-left bg-white border border-[#F4C8D6] rounded-lg p-5 hover:border-[#7A0C18] transition-colors"
            >
              <div className="text-xs font-medium text-slate-500">Camp Approvals Queue</div>
              <div className="mt-1.5 font-display text-2xl font-bold text-[#7A0C18] tabular-nums">{overview?.pendingCamps ?? 0}</div>
              <div className="mt-2 text-xs font-semibold text-[#4A0815]">Review pending camps →</div>
            </button>
            <button
              type="button"
              onClick={() => setTab('complaints')}
              className="text-left bg-white border border-[#F4C8D6] rounded-lg p-5 hover:border-[#7A0C18] transition-colors"
            >
              <div className="text-xs font-medium text-slate-500">Open Support Cases</div>
              <div className="mt-1.5 font-display text-2xl font-bold text-[#7A0C18] tabular-nums">{overview?.openComplaints ?? 0}</div>
              <div className="mt-2 text-xs font-semibold text-[#4A0815]">Manage complaints →</div>
            </button>
          </div>
        </div>
      )}

      {tab === 'donors' && (
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Donor Management</h1>
            <p className="mt-1 text-sm text-slate-600">Search, filter, and activate or deactivate donor accounts. Sensitive fields remain restricted to Administration.</p>
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={donorSearch} onChange={(e) => setDonorSearch(e.target.value)} placeholder="Search name, email, city..." className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
            <select value={donorBg} onChange={(e) => setDonorBg(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
              <option value="">All blood groups</option>
              {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
            </select>
            <input value={donorCity} onChange={(e) => setDonorCity(e.target.value)} placeholder="Filter by city" className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Donor</th>
                  <th className="px-4 py-3">Blood Group</th>
                  <th className="px-4 py-3">City / Area</th>
                  <th className="px-4 py-3 text-right">Regs / Done</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {donors.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{d.fullName}</div>
                      <div className="text-xs text-slate-500">{d.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#7A0C18]">{d.bloodGroup}</td>
                    <td className="px-4 py-3 text-slate-700">{d.city}, {d.area}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{d.registrationCount} / {d.donationCount}</td>
                    <td className="px-4 py-3"><StatusTag status={d.accountStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      {d.accountStatus === 'ACTIVE' ? (
                        <button type="button" onClick={() => handleDonorStatus(d.id, 'INACTIVE')} className="text-xs font-semibold text-[#7A0C18] hover:underline">
                          Deactivate
                        </button>
                      ) : (
                        <button type="button" onClick={() => handleDonorStatus(d.id, 'ACTIVE')} className="text-xs font-semibold text-emerald-700 hover:underline">
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'organizers' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">Organizer Verification</h1>
              <p className="mt-1 text-sm text-slate-600">Approve, reject, suspend, or reactivate camp organizer accounts.</p>
            </div>
            <select value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>

          <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Organization</th>
                  <th className="px-4 py-3">Type & License</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3 text-right">Camps / Don.</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {organizers.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{o.organizationName}</div>
                      <div className="text-xs text-slate-500">{o.contactPerson} · {o.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div>{o.organizationType}</div>
                      <div className="font-mono text-slate-500">{o.licenseReference || 'N/A'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{o.city}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{o.campCount} / {o.completedDonations}</td>
                    <td className="px-4 py-3"><StatusTag status={o.verificationStatus} /></td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {o.verificationStatus === 'PENDING' && (
                        <>
                          <button type="button" onClick={() => runOrganizerAction(o.id, 'approve')} className="text-xs font-semibold text-emerald-700 hover:underline">Approve</button>
                          <button
                            type="button"
                            onClick={() => {
                              setReasonText('');
                              setReasonModal({
                                title: `Reject ${o.organizationName}`,
                                label: 'Reason for rejection',
                                requireReason: true,
                                onConfirm: (r) => runOrganizerAction(o.id, 'reject', r),
                              });
                            }}
                            className="text-xs font-semibold text-[#7A0C18] hover:underline"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {o.verificationStatus === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReasonText('');
                            setReasonModal({
                              title: `Suspend ${o.organizationName}`,
                              label: 'Suspension note (optional)',
                              requireReason: false,
                              onConfirm: (r) => runOrganizerAction(o.id, 'suspend', r),
                            });
                          }}
                          className="text-xs font-semibold text-[#7A0C18] hover:underline"
                        >
                          Suspend
                        </button>
                      )}
                      {['SUSPENDED', 'REJECTED'].includes(o.verificationStatus) && (
                        <button type="button" onClick={() => runOrganizerAction(o.id, 'reactivate')} className="text-xs font-semibold text-emerald-700 hover:underline">
                          Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'camps' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">Camp Management</h1>
              <p className="mt-1 text-sm text-slate-600">Review pending donation camps, monitor capacity, and inspect registrations.</p>
            </div>
            <select value={campStatusFilter} onChange={(e) => setCampStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All statuses</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="COMPLETED">Completed</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Camp</th>
                  <th className="px-4 py-3">Organizer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Reg / Cap</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {camps.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{c.title}</div>
                      <div className="text-xs text-slate-500">{c.venueName}, {c.city}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{c.organizerName}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{c.campDate}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{c.registeredCount} / {c.maxCapacity}</td>
                    <td className="px-4 py-3"><StatusTag status={c.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => handleOpenCampRegs(c)} className="text-xs font-semibold text-[#4A0815] hover:underline">Regs</button>
                      {c.status === 'PENDING_APPROVAL' && (
                        <>
                          <button type="button" onClick={() => runCampAction(c.id, 'approve')} className="text-xs font-semibold text-emerald-700 hover:underline">Approve</button>
                          <button
                            type="button"
                            onClick={() => {
                              setReasonText('');
                              setReasonModal({
                                title: `Reject ${c.title}`,
                                label: 'Reason for rejection',
                                requireReason: true,
                                onConfirm: (r) => runCampAction(c.id, 'reject', r),
                              });
                            }}
                            className="text-xs font-semibold text-[#7A0C18] hover:underline"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {c.status === 'APPROVED' && (
                        <>
                          <button type="button" onClick={() => runCampAction(c.id, 'complete')} className="text-xs font-semibold text-slate-700 hover:underline">Mark Done</button>
                          <button
                            type="button"
                            onClick={() => {
                              setReasonText('');
                              setReasonModal({
                                title: `Cancel ${c.title}`,
                                label: 'Cancellation reason',
                                requireReason: false,
                                onConfirm: (r) => runCampAction(c.id, 'cancel', r),
                              });
                            }}
                            className="text-xs font-semibold text-[#7A0C18] hover:underline"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'emergencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateAdminEmg} className="lg:col-span-4 bg-white border border-[#F4C8D6] rounded-lg p-5 space-y-3 h-fit">
            <h2 className="font-display text-lg font-bold text-[#4A0815]">Publish Verified Request</h2>
            <input required placeholder="Hospital / Blood bank name" value={newEmg.organizationName} onChange={(e) => setNewEmg({ ...newEmg, organizationName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            <div className="grid grid-cols-2 gap-2">
              <select value={newEmg.requiredBloodGroup} onChange={(e) => setNewEmg({ ...newEmg, requiredBloodGroup: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
              <input type="number" min={1} max={50} value={newEmg.unitsNeeded} onChange={(e) => setNewEmg({ ...newEmg, unitsNeeded: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="City" value={newEmg.city} onChange={(e) => setNewEmg({ ...newEmg, city: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
              <input type="date" required value={newEmg.requiredDate} onChange={(e) => setNewEmg({ ...newEmg, requiredDate: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={newEmg.urgency} onChange={(e) => setNewEmg({ ...newEmg, urgency: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="STANDARD">Standard</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <input placeholder="Ref. ID" value={newEmg.clinicalReference} onChange={(e) => setNewEmg({ ...newEmg, clinicalReference: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <textarea required minLength={10} rows={3} placeholder="Verified hospital contact instructions..." value={newEmg.contactInstructions} onChange={(e) => setNewEmg({ ...newEmg, contactInstructions: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            <button type="submit" className="w-full py-2 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]">
              Publish Verified Request
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#F4C8D6] rounded-lg p-5">
            <h1 className="font-display text-lg font-bold text-[#4A0815] mb-4">Emergency Request Verification Queue</h1>
            {emergencies.length === 0 ? (
              <EmptyState title="No emergency requests" description="Submitted requests from verified organizations appear here." />
            ) : (
              <div className="divide-y divide-[#F8D7E2]">
                {emergencies.map((emg) => (
                  <div key={emg.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-[#7A0C18]">{emg.requiredBloodGroup}</span>
                        <span className="font-semibold text-slate-900">{emg.organizationName}</span>
                        <StatusTag status={emg.urgency} />
                        <StatusTag status={emg.status} />
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {emg.city} · {emg.unitsNeeded} units · By {emg.requiredDate} · {emg.responseCount} voluntary donor response(s)
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">{emg.contactInstructions}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {emg.status === 'PENDING_VERIFICATION' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/emergency-requests/${emg.id}/verify`, { method: 'POST', body: JSON.stringify({ decision: 'APPROVED' }) });
                              onNotify('success', 'Emergency request verified and published.');
                              void loadEmergencies();
                              void loadOverview();
                            }}
                            className="px-3 py-1 rounded bg-emerald-700 text-white text-xs font-semibold"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/emergency-requests/${emg.id}/verify`, { method: 'POST', body: JSON.stringify({ decision: 'REJECTED' }) });
                              onNotify('info', 'Emergency request rejected.');
                              void loadEmergencies();
                            }}
                            className="px-3 py-1 rounded border border-[#7A0C18] text-[#7A0C18] text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {emg.status === 'APPROVED' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/emergency-requests/${emg.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'FULFILLED' }) });
                              onNotify('success', 'Marked as fulfilled.');
                              void loadEmergencies();
                            }}
                            className="px-2.5 py-1 rounded bg-[#4A0815] text-white text-xs font-semibold"
                          >
                            Fulfilled
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/emergency-requests/${emg.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'EXPIRED' }) });
                              onNotify('info', 'Marked as expired.');
                              void loadEmergencies();
                            }}
                            className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-xs font-semibold"
                          >
                            Expire
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'complaints' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Complaints & Support Management</h1>
            <select value={cmpFilter} onChange={(e) => setCmpFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          {complaints.length === 0 ? (
            <EmptyState title="No complaints found" description="Public and donor support submissions will appear here." />
          ) : (
            <div className="bg-white border border-[#F4C8D6] rounded-lg divide-y divide-[#F8D7E2]">
              {complaints.map((c) => (
                <div key={c.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">{c.subject}</span>
                      <StatusTag status={c.status} />
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{c.category} · {c.reporterName} ({c.reporterEmail}) · {c.createdAt.slice(0, 10)}</div>
                    <p className="text-sm text-slate-600 mt-2">{c.description}</p>
                    {c.resolutionNotes && (
                      <div className="mt-2 text-xs text-slate-700 bg-slate-50 border border-[#F4C8D6] rounded p-2">
                        <strong>Resolution:</strong> {c.resolutionNotes}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCmp(c);
                      setCmpStatus(c.status);
                      setCmpNotes(c.resolutionNotes || '');
                    }}
                    className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-semibold hover:bg-slate-50 shrink-0"
                  >
                    Update Case
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#4A0815]">Reports & Analytics</h1>
            <p className="mt-1 text-sm text-slate-600">All charts and tables are computed directly from the DonorCircle database.</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#4A0815] mb-4">Blood Group Distribution</h2>
              <HorizontalBarList data={reports?.bloodGroups ?? []} accent="#7A0C18" />
            </div>
            <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#4A0815] mb-4">City-wise Donors</h2>
              <HorizontalBarList data={reports?.cityDonors ?? []} accent="#4A0815" />
            </div>
            <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#4A0815] mb-4">Monthly Completed Donations</h2>
              <SvgColumnChart data={reports?.monthlyDonations ?? []} color="#4A0815" />
            </div>
            <div className="bg-white border border-[#F4C8D6] rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#4A0815] mb-4">Emergency Request Statistics</h2>
              <HorizontalBarList data={reports?.emergencyStats ?? []} accent="#7A0C18" />
            </div>
          </div>

          <div className="bg-white border border-[#F4C8D6] rounded-lg p-5 overflow-x-auto">
            <h2 className="text-base font-semibold text-[#4A0815] mb-4">Camp-wise Registration & Completion</h2>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Camp</th>
                  <th className="px-4 py-2.5">City</th>
                  <th className="px-4 py-2.5 text-right">Capacity</th>
                  <th className="px-4 py-2.5 text-right">Registrations</th>
                  <th className="px-4 py-2.5 text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {(reports?.campRegistrations ?? []).map((r, idx) => (
                  <tr key={`${r.label}-${r.city}-${idx}`}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.label}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.city}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.capacity}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.registrations}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#7A0C18]">{r.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-[#F4C8D6] rounded-lg p-5 overflow-x-auto">
            <h2 className="text-base font-semibold text-[#4A0815] mb-4">Organizer Performance</h2>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Organization</th>
                  <th className="px-4 py-2.5">City</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Camps</th>
                  <th className="px-4 py-2.5 text-right">Registrations</th>
                  <th className="px-4 py-2.5 text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {(reports?.organizerPerformance ?? []).map((o, idx) => (
                  <tr key={`${o.name}-${o.city}-${idx}`}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{o.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{o.city}</td>
                    <td className="px-4 py-2.5"><StatusTag status={o.status} /></td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{o.camps}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{o.registrations}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#4A0815]">{o.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">Activity Audit History</h1>
              <p className="mt-1 text-sm text-slate-600">Immutable record of key platform, security, and administrative events.</p>
            </div>
            <input
              value={actFilter}
              onChange={(e) => { setActFilter(e.target.value); setActPage(1); }}
              placeholder="Filter action (e.g., CAMP, LOGIN)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white w-full sm:w-56"
            />
          </div>
          <div className="bg-white border border-[#F4C8D6] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {activities.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">{a.createdAt.slice(0, 19)}</td>
                    <td className="px-4 py-2.5 text-slate-900">
                      {a.actorName} <span className="text-xs text-slate-400">({a.actorRole || 'SYSTEM'})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#4A0815]">{a.action}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{a.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={actPage} totalPages={actTotalPages} onPage={setActPage} />
        </div>
      )}

      {/* Generic Reason Modal */}
      <Modal open={Boolean(reasonModal)} title={reasonModal?.title || 'Confirm Action'} onClose={() => setReasonModal(null)}>
        {reasonModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reasonModal.onConfirm(reasonText);
              setReasonModal(null);
            }}
            className="space-y-4 text-sm"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{reasonModal.label}</label>
              <textarea
                required={reasonModal.requireReason}
                minLength={reasonModal.requireReason ? 4 : 0}
                rows={3}
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReasonModal(null)} className="px-4 py-2 rounded-md border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#7A0C18] text-white font-semibold">Confirm</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Admin Camp Registrations Modal */}
      <Modal open={Boolean(campRegsModal)} title={campRegsModal ? `Registrations — ${campRegsModal.camp.title}` : 'Registrations'} onClose={() => setCampRegsModal(null)} wide>
        {campRegsModal && (
          campRegsModal.items.length === 0 ? (
            <p className="text-sm text-slate-500">No registrations recorded for this camp.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Reg. ID</th>
                  <th className="px-3 py-2">Donor</th>
                  <th className="px-3 py-2">Blood Group</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8D7E2]">
                {campRegsModal.items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono text-xs">{r.registrationCode}</td>
                    <td className="px-3 py-2">{r.donorName} ({r.donorCity})</td>
                    <td className="px-3 py-2 font-mono text-[#7A0C18] font-semibold">{r.donorBloodGroup}</td>
                    <td className="px-3 py-2"><StatusTag status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </Modal>

      {/* Update Complaint Modal */}
      <Modal open={Boolean(activeCmp)} title="Update Support Case" onClose={() => setActiveCmp(null)}>
        {activeCmp && (
          <form onSubmit={handleUpdateComplaint} className="space-y-4 text-sm">
            <div className="font-semibold text-slate-900">{activeCmp.subject}</div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select value={cmpStatus} onChange={(e) => setCmpStatus(e.target.value as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED')} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Resolution Notes</label>
              <textarea rows={3} value={cmpNotes} onChange={(e) => setCmpNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveCmp(null)} className="px-4 py-2 rounded-md border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#4A0815] text-white font-semibold">Save Update</button>
            </div>
          </form>
        )}
      </Modal>
    </DashboardShell>
  );
}
