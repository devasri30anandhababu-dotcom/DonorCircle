import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  Clock,
  ArrowRight,
  ShieldCheck,
  Building2,
  HeartPulse,
  CheckCircle2,
} from 'lucide-react';
import type { AuthUser, DonationCamp, EmergencyRequest } from '../types.ts';
import { apiRequest } from '../api.ts';
import { BrandMark, StatusTag, Pagination, EmptyState, SkeletonRows, ResilientImage, Modal } from '../components/ui.tsx';

const HERO_IMG = '/src/assets/images/hero_donation_camp_1798486241209.jpg';
const TEAM_IMG = '/src/assets/images/camp_medical_team_1798486241777.jpg';
const HALL_IMG = '/src/assets/images/camp_community_hall_1798486239821.jpg';
const HOSP_IMG = '/src/assets/images/camp_emergency_hospital_1798486241672.jpg';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function PublicSite({
  user,
  onGoAuth,
  onGoDashboard,
  onNotify,
}: {
  user: AuthUser | null;
  onGoAuth: (mode: 'login' | 'register-donor' | 'register-organizer') => void;
  onGoDashboard: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [stats, setStats] = useState({
    verifiedDonors: 0,
    approvedOrganizers: 0,
    upcomingCamps: 0,
    completedDonations: 0,
    activeEmergencies: 0,
  });

  const [camps, setCamps] = useState<DonationCamp[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [campsLoading, setCampsLoading] = useState(true);
  const [campSearch, setCampSearch] = useState('');
  const [campCity, setCampCity] = useState('');
  const [campDate, setCampDate] = useState('');
  const [campStatus, setCampStatus] = useState('');
  const [campPage, setCampPage] = useState(1);
  const [campTotalPages, setCampTotalPages] = useState(1);
  const [selectedCamp, setSelectedCamp] = useState<DonationCamp | null>(null);

  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [emgGroup, setEmgGroup] = useState('');
  const [emgLoading, setEmgLoading] = useState(true);

  // Contact / Support form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactCategory, setContactCategory] = useState('General Inquiry');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<typeof stats>('/api/public/stats').then(setStats).catch(() => undefined);
  }, []);

  const loadCamps = useCallback(async () => {
    setCampsLoading(true);
    try {
      const q = new URLSearchParams({ page: String(campPage), pageSize: '6' });
      if (campSearch.trim()) q.set('search', campSearch.trim());
      if (campCity) q.set('city', campCity);
      if (campDate) q.set('date', campDate);
      if (campStatus) q.set('status', campStatus);
      const res = await apiRequest<{
        items: DonationCamp[];
        totalPages: number;
        cities: string[];
      }>(`/api/public/camps?${q.toString()}`);
      setCamps(res.items);
      setCampTotalPages(res.totalPages);
      setCities(res.cities);
    } catch {
      onNotify('error', 'Unable to load donation camps right now.');
    } finally {
      setCampsLoading(false);
    }
  }, [campPage, campSearch, campCity, campDate, campStatus, onNotify]);

  useEffect(() => {
    void loadCamps();
  }, [loadCamps]);

  const loadEmergencies = useCallback(async () => {
    setEmgLoading(true);
    try {
      const q = new URLSearchParams();
      if (emgGroup) q.set('bloodGroup', emgGroup);
      const res = await apiRequest<{ items: EmergencyRequest[] }>(
        `/api/public/emergency-requests?${q.toString()}`
      );
      setEmergencies(res.items);
    } catch {
      onNotify('error', 'Unable to load emergency requests.');
    } finally {
      setEmgLoading(false);
    }
  }, [emgGroup, onNotify]);

  useEffect(() => {
    void loadEmergencies();
  }, [loadEmergencies]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/public/complaints', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          category: contactCategory,
          subject: contactSubject,
          description: contactMessage,
        }),
      });
      onNotify('success', res.message);
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF0F3] text-slate-900">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#F4C8D6]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandMark className="w-7 h-7" />
            <span className="font-display font-bold text-lg tracking-tight text-[#4A0815]">
              DonorCircle
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-[#7A0C18] transition-colors whitespace-nowrap shrink-0">About</a>
            <a href="#how-it-works" className="hover:text-[#7A0C18] transition-colors whitespace-nowrap shrink-0">How It Works</a>
            <a href="#camps" className="hover:text-[#7A0C18] transition-colors whitespace-nowrap shrink-0">Camps</a>
            <a href="#emergency" className="hover:text-[#7A0C18] transition-colors whitespace-nowrap shrink-0">Emergency</a>
            <a href="#contact" className="hover:text-[#7A0C18] transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onGoDashboard}
                className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-sm font-medium hover:bg-[#520710] transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onGoAuth('login')}
                className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-sm font-medium hover:bg-[#520710] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="bg-gradient-to-br from-[#3B0712] via-[#5C0C1B] to-[#8C0F1F] border-b border-[#7A0C18] text-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="inline-flex items-center self-start px-3 py-1 rounded-full bg-[#FF6B9A]/20 border border-[#FF6B9A]/40 text-xs font-semibold text-[#FFC2D4] tracking-wide">
                Community Donation Camp Network
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                Every Donation Creates Hope.
              </h1>
              <p className="mt-5 text-base text-pink-100/90 leading-relaxed max-w-lg">
                DonorCircle connects voluntary donors with administrator-verified blood donation camps, licensed organizers, and vetted hospital emergency requests—while keeping donor contact details private.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onGoAuth('register-donor')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-r from-[#EC4899] to-[#FF6B9A] text-white text-sm font-semibold hover:from-[#DB2777] hover:to-[#F43F5E] transition-colors whitespace-nowrap shrink-0 shadow-md shadow-rose-950/40"
                >
                  Register as Donor
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onGoAuth('register-organizer')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-pink-200/60 text-white text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  Host a Donation Camp
                </button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-pink-200/80">
                <span>Role-based access control</span>
                <span aria-hidden="true">·</span>
                <span>Verified organizers only</span>
                <span aria-hidden="true">·</span>
                <span>Private donor directory</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-full min-h-[280px] sm:min-h-[380px] rounded-xl overflow-hidden border border-pink-300/30 bg-[#2B040D] shadow-xl shadow-black/30">
                <ResilientImage
                  src={HERO_IMG}
                  alt="Medical staff assisting voluntary blood donors inside a bright community civic hall"
                  fallbackTitle="Community Donation Camp"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Metrics Row */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 -mt-px">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#F8D7E2] bg-white border-x border-b border-[#F4C8D6]">
          {[
            { label: 'Active Voluntary Donors', value: stats.verifiedDonors, sub: 'Privacy protected' },
            { label: 'Verified Organizers', value: stats.approvedOrganizers, sub: 'Admin approved' },
            { label: 'Upcoming Open Camps', value: stats.upcomingCamps, sub: 'Accepting registrations' },
            { label: 'Verified Donations Recorded', value: stats.completedDonations, sub: 'Medical staff confirmed' },
          ].map((m) => (
            <div key={m.label} className="px-6 py-5">
              <div className="text-xs font-medium text-slate-500">{m.label}</div>
              <div className="mt-1.5 text-3xl font-bold font-display text-[#4A0815] tabular-nums">
                {m.value}
              </div>
              <div className="mt-1 text-xs text-slate-500">{m.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <h2 className="font-display text-3xl font-bold text-[#4A0815] tracking-tight">
              Built for accountable community blood drives.
            </h2>
            <p className="mt-4 text-slate-600 leading-relaxed">
              Informal social media posts lead to duplicate calls, unverified venues, and exposed phone numbers. DonorCircle replaces ad-hoc coordination with structured approval workflows across three dedicated portals: Donor, Camp Organizer, and Administrator.
            </p>
            <div className="mt-8 space-y-5 border-t border-[#F4C8D6] pt-6">
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-[#7A0C18] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Medical screening stays with qualified professionals</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    The platform records attendance and physician-confirmed outcomes—never automated medical eligibility determinations.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Building2 className="w-5 h-5 text-[#4A0815] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Re-verification on critical schedule changes</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    If an organizer modifies an approved camp's date, time, or venue, it returns to Admin review and alerts registered donors automatically.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <HeartPulse className="w-5 h-5 text-[#7A0C18] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Voluntary emergency responses with strict privacy</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Donors voluntarily respond to verified hospital requests. Phone numbers, home addresses, and exact locations are never published.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <div className="rounded-lg overflow-hidden border border-[#F4C8D6] bg-white col-span-2 aspect-[16/10]">
              <ResilientImage
                src={HALL_IMG}
                alt="Contemporary community health center prepared for voluntary blood donation"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-lg overflow-hidden border border-[#F4C8D6] bg-white aspect-[4/3]">
              <ResilientImage
                src={TEAM_IMG}
                alt="Healthcare staff reviewing intake forms at a blood drive reception desk"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-lg overflow-hidden border border-[#F4C8D6] bg-white aspect-[4/3]">
              <ResilientImage
                src={HOSP_IMG}
                alt="Hospital blood bank wing entrance at sunset"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white border-y border-[#F4C8D6] py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold text-[#4A0815] tracking-tight">
              How DonorCircle works
            </h2>
            <p className="mt-2 text-slate-600">
              Three verified stages from organizer onboarding to completed community donation.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                num: '01.',
                title: 'Organizers & camps are verified',
                text: 'Non-profits, hospitals, and licensed blood banks register with licensing references. Only Admin-approved organizations can publish donation camps.',
              },
              {
                num: '02.',
                title: 'Donors discover & reserve slots',
                text: 'Registered donors filter approved camps by city and date, view real-time slot capacity, and receive instant confirmation and status updates.',
              },
              {
                num: '03.',
                title: 'Clinicians record verified donations',
                text: 'After on-site medical screening and donation, authorized staff log the completion record so the donor’s history and platform analytics stay accurate.',
              },
            ].map((step) => (
              <div key={step.num} className="border-t border-[#F4C8D6] pt-6">
                <div className="font-mono text-sm font-semibold text-[#7A0C18]">{step.num}</div>
                <h3 className="mt-2 text-lg font-semibold text-[#4A0815]">{step.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Public Donation Camps Discovery */}
      <section id="camps" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#4A0815] tracking-tight">
              Available Donation Camps
            </h2>
            <p className="mt-2 text-slate-600">
              Browse administrator-approved camps with live slot availability.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGoAuth('login')}
            className="text-sm font-semibold text-[#7A0C18] hover:underline whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            Sign in as Donor to register →
          </button>
        </div>

        {/* Filters */}
        <div className="mt-7 bg-white border border-[#F4C8D6] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={campSearch}
              onChange={(e) => {
                setCampSearch(e.target.value);
                setCampPage(1);
              }}
              placeholder="Search title, venue, organizer..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:border-[#7A0C18]"
            />
          </div>
          <select
            value={campCity}
            onChange={(e) => {
              setCampCity(e.target.value);
              setCampPage(1);
            }}
            aria-label="Filter by city"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="">All cities</option>
            {cities.map((c, idx) => (
              <option key={`${c}-${idx}`} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="date"
            value={campDate}
            onChange={(e) => {
              setCampDate(e.target.value);
              setCampPage(1);
            }}
            aria-label="Filter by camp date"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          />
          <select
            value={campStatus}
            onChange={(e) => {
              setCampStatus(e.target.value);
              setCampPage(1);
            }}
            aria-label="Filter by status"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="">All public statuses</option>
            <option value="APPROVED">Open / Approved</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        <div className="mt-6">
          {campsLoading ? (
            <SkeletonRows count={3} />
          ) : camps.length === 0 ? (
            <EmptyState
              title="No camps match your filters"
              description="Try clearing the search term, city, or date filter to view available verified camps."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setCampSearch('');
                    setCampCity('');
                    setCampDate('');
                    setCampStatus('');
                    setCampPage(1);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {camps.map((camp) => (
                  <article
                    key={camp.id}
                    className="bg-white border border-[#F4C8D6] rounded-lg p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-semibold text-[#4A0815] leading-snug">
                          {camp.title}
                        </h3>
                        <StatusTag status={camp.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {camp.organizerName}
                      </p>
                      <p className="mt-3 text-sm text-slate-600 line-clamp-2">
                        {camp.description}
                      </p>
                      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums">{camp.campDate}</span>
                          <span aria-hidden="true">·</span>
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums">{camp.startTime}–{camp.endTime}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{camp.venueName}, {camp.city}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        <span className="font-mono font-semibold text-[#4A0815] tabular-nums">
                          {camp.availableSlots}
                        </span>{' '}
                        slots open of{' '}
                        <span className="font-mono tabular-nums">{camp.maxCapacity}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCamp(camp)}
                        className="text-xs font-semibold text-[#7A0C18] hover:underline whitespace-nowrap shrink-0"
                      >
                        View details
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="mt-6">
                <Pagination page={campPage} totalPages={campTotalPages} onPage={setCampPage} />
              </div>
            </>
          )}
        </div>
      </section>

      {/* Verified Emergency Requests */}
      <section id="emergency" className="bg-white border-y border-[#F4C8D6] py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#4A0815] tracking-tight">
                Verified Emergency Requests
              </h2>
              <p className="mt-2 text-slate-600">
                Hospital and blood bank requests reviewed by Administration. No donor contact data is publicly displayed.
              </p>
            </div>
            <select
              value={emgGroup}
              onChange={(e) => setEmgGroup(e.target.value)}
              aria-label="Filter emergency requests by blood group"
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white w-full sm:w-44"
            >
              <option value="">All blood groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>

          <div className="mt-7 overflow-x-auto border border-[#F4C8D6] rounded-lg">
            {emgLoading ? (
              <div className="p-5"><SkeletonRows count={3} /></div>
            ) : emergencies.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No verified emergency requests match your selection right now.
              </div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-[#F4C8D6] text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Blood Group</th>
                    <th className="px-4 py-3">Verified Organization</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3 text-right">Units</th>
                    <th className="px-4 py-3">Required By</th>
                    <th className="px-4 py-3">Urgency</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F8D7E2] bg-white">
                  {emergencies.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-[#7A0C18] tabular-nums">
                        {req.requiredBloodGroup}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{req.organizationName}</div>
                        <div className="text-xs text-slate-500 mt-0.5 max-w-md truncate">
                          {req.contactInstructions}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{req.city}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {req.unitsNeeded}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                        {req.requiredDate}
                      </td>
                      <td className="px-4 py-3"><StatusTag status={req.urgency} /></td>
                      <td className="px-4 py-3"><StatusTag status={req.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {req.status === 'APPROVED' ? (
                          <button
                            type="button"
                            onClick={() => (user ? onGoDashboard() : onGoAuth('login'))}
                            className="text-xs font-semibold text-[#7A0C18] hover:underline whitespace-nowrap"
                          >
                            {user?.role === 'DONOR' ? 'Respond in Portal' : 'Sign in to Respond'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Closed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* Contact / Support Form */}
      <section id="contact" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-bold text-[#4A0815] tracking-tight">
              Contact & Support
            </h2>
            <p className="mt-3 text-slate-600 leading-relaxed">
              Report a camp concern, ask about organizer verification, or submit feedback. Every submission is tracked inside the Admin complaints queue.
            </p>
            <div className="mt-6 space-y-2 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Direct database-backed support tickets</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Strict confidentiality for reported concerns</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 bg-white border border-[#F4C8D6] rounded-lg p-6 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="c-name">
                  Full Name
                </label>
                <input
                  id="c-name"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  placeholder="Your full name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="c-email">
                  Email Address
                </label>
                <input
                  id="c-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  placeholder="you@example.org"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="c-cat">
                  Category
                </label>
                <select
                  id="c-cat"
                  value={contactCategory}
                  onChange={(e) => setContactCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option>General Inquiry</option>
                  <option>Camp Scheduling</option>
                  <option>Organizer Verification</option>
                  <option>Emergency Request Issue</option>
                  <option>Privacy Concern</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="c-subj">
                  Subject
                </label>
                <input
                  id="c-subj"
                  required
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  placeholder="Short summary"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="c-msg">
                Message
              </label>
              <textarea
                id="c-msg"
                rows={4}
                required
                minLength={10}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                placeholder="Share the details so our administrator can assist you..."
              />
            </div>

            <button
              type="submit"
              disabled={contactSubmitting}
              className="px-5 py-2.5 rounded-md bg-[#4A0815] text-white text-sm font-semibold hover:bg-[#2B040D] disabled:opacity-50 transition-colors"
            >
              {contactSubmitting ? 'Submitting...' : 'Submit Inquiry'}
            </button>
          </form>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#F4C8D6] py-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2.5">
            <BrandMark className="w-6 h-6" />
            <span className="font-display font-bold text-[#4A0815]">DonorCircle</span>
            <span aria-hidden="true">·</span>
            <span>Every Donation Creates Hope.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <a href="#camps" className="hover:text-[#7A0C18]">Camps</a>
            <a href="#emergency" className="hover:text-[#7A0C18]">Emergency Requests</a>
            <a href="#contact" className="hover:text-[#7A0C18]">Support</a>
            <a href="/api/download/project.zip" download="DonorCircle.zip" className="hover:text-[#7A0C18]">Download ZIP</a>
            <button type="button" onClick={() => onGoAuth('login')} className="hover:text-[#7A0C18]">
              Sign In
            </button>
          </div>
        </div>
      </footer>

      {/* Public Camp Details Modal */}
      <Modal
        open={Boolean(selectedCamp)}
        title={selectedCamp?.title || 'Camp Details'}
        onClose={() => setSelectedCamp(null)}
        wide
      >
        {selectedCamp && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600 font-medium">{selectedCamp.organizerName}</span>
              <StatusTag status={selectedCamp.status} />
            </div>
            <p className="text-slate-700 leading-relaxed">{selectedCamp.description}</p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F4C8D6]">
              <div>
                <dt className="text-xs text-slate-500">Date & Time</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                  {selectedCamp.campDate} · {selectedCamp.startTime}–{selectedCamp.endTime}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Available Slots</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                  {selectedCamp.availableSlots} open / {selectedCamp.maxCapacity} total
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Venue & Address</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {selectedCamp.venueName} — {selectedCamp.fullAddress}, {selectedCamp.city}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Priority Blood Groups</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {selectedCamp.requiredBloodGroups || 'All Blood Groups'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Organizer Contact</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{selectedCamp.contactInfo}</dd>
              </div>
              {selectedCamp.donorInstructions && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Instructions for Donors</dt>
                  <dd className="text-slate-700 mt-0.5">{selectedCamp.donorInstructions}</dd>
                </div>
              )}
            </dl>
            <div className="pt-4 border-t border-[#F4C8D6] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedCamp(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-sm font-medium hover:bg-slate-50"
              >
                Close
              </button>
              {selectedCamp.status === 'APPROVED' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCamp(null);
                    if (user?.role === 'DONOR') onGoDashboard();
                    else onGoAuth('login');
                  }}
                  className="px-4 py-2 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710]"
                >
                  {user?.role === 'DONOR' ? 'Register in Donor Portal' : 'Sign In to Register'}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
