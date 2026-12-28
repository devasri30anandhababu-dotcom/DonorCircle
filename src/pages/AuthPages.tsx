import React, { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { AuthUser, UserRole } from '../types.ts';
import { apiRequest } from '../api.ts';
import { BrandMark } from '../components/ui.tsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const ORG_TYPES = [
  'Non-Profit Blood Trust',
  'Hospital Blood Bank',
  'Licensed Blood Bank',
  'University / Campus Chapter',
  'Community Civic Organization',
];

export function AuthPages({
  mode,
  onChangeMode,
  onBackHome,
  onAuthenticated,
}: {
  mode: 'login' | 'register-donor' | 'register-organizer';
  onChangeMode: (m: 'login' | 'register-donor' | 'register-organizer') => void;
  onBackHome: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}) {
  const [roleTab, setRoleTab] = useState<UserRole>('DONOR');
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // First-run Admin Setup fields
  const [setupName, setSetupName] = useState('Platform Administrator');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupMobile, setSetupMobile] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Donor registration fields
  const [dFullName, setDFullName] = useState('');
  const [dEmail, setDEmail] = useState('');
  const [dMobile, setDMobile] = useState('');
  const [dDob, setDDob] = useState('');
  const [dGender, setDGender] = useState('');
  const [dBloodGroup, setDBloodGroup] = useState('O+');
  const [dCity, setDCity] = useState('');
  const [dArea, setDArea] = useState('');
  const [dAddress, setDAddress] = useState('');
  const [dPassword, setDPassword] = useState('');
  const [dConfirm, setDConfirm] = useState('');
  const [dConsent, setDConsent] = useState(false);

  // Organizer registration fields
  const [oName, setOName] = useState('');
  const [oContact, setOContact] = useState('');
  const [oEmail, setOEmail] = useState('');
  const [oMobile, setOMobile] = useState('');
  const [oType, setOType] = useState(ORG_TYPES[0]);
  const [oLicense, setOLicense] = useState('');
  const [oCity, setOCity] = useState('');
  const [oAddress, setOAddress] = useState('');
  const [oPassword, setOPassword] = useState('');
  const [oConfirm, setOConfirm] = useState('');

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    apiRequest<{ adminSetupRequired: boolean }>('/api/auth/status')
      .then((res) => setAdminSetupRequired(res.adminSetupRequired))
      .catch(() => undefined);
  }, [mode, roleTab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          expectedRole: roleTab,
        }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin/setup', {
        method: 'POST',
        body: JSON.stringify({
          fullName: setupName,
          email: setupEmail,
          mobileNumber: setupMobile,
          password: setupPassword,
          confirmPassword: setupConfirm,
        }),
      });
      setAdminSetupRequired(false);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDonorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!dConsent) {
      setError('Please consent to the DonorCircle privacy policy to continue.');
      return;
    }
    if (dPassword !== dConfirm) {
      setError('Password and confirm password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register/donor', {
        method: 'POST',
        body: JSON.stringify({
          fullName: dFullName,
          email: dEmail,
          mobileNumber: dMobile,
          dateOfBirth: dDob,
          gender: dGender,
          bloodGroup: dBloodGroup,
          city: dCity,
          area: dArea,
          address: dAddress,
          password: dPassword,
          confirmPassword: dConfirm,
          privacyConsent: dConsent,
        }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Donor registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrganizerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (oPassword !== oConfirm) {
      setError('Password and confirm password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/register/organizer', {
        method: 'POST',
        body: JSON.stringify({
          organizationName: oName,
          contactPerson: oContact,
          email: oEmail,
          mobileNumber: oMobile,
          organizationType: oType,
          licenseReference: oLicense,
          city: oCity,
          address: oAddress,
          password: oPassword,
          confirmPassword: oConfirm,
        }),
      });
      setSuccessMsg(res.message);
      setOName('');
      setOContact('');
      setOEmail('');
      setOMobile('');
      setOLicense('');
      setOCity('');
      setOAddress('');
      setOPassword('');
      setOConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#3B0712] via-[#5C0C1B] to-[#FFF0F3] flex flex-col">
      <header className="bg-[#3B0712]/90 backdrop-blur border-b border-pink-200/20 h-16 px-4 sm:px-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-pink-100 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to DonorCircle
        </button>
        <div className="flex items-center gap-2">
          <BrandMark className="w-6 h-6" />
          <span className="font-display font-bold text-white">DonorCircle</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className={`w-full ${mode === 'login' ? 'max-w-md' : 'max-w-2xl'} bg-white border border-[#F4C8D6] rounded-xl p-6 sm:p-8 shadow-xl shadow-rose-950/20`}>
          {/* Top Mode Tabs */}
          <div className="flex items-center gap-1 p-1 bg-[#FFE4EC] rounded-lg mb-6">
            {[
              { id: 'login' as const, label: 'Sign In' },
              { id: 'register-donor' as const, label: 'Donor Signup' },
              { id: 'register-organizer' as const, label: 'Organizer Signup' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeMode(t.id)}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === t.id
                    ? 'bg-white text-[#4A0815] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2.5 p-3 rounded-md border border-[#F28BAA] bg-[#FFE4EC] text-sm text-[#520710]">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2.5 p-3 rounded-md border border-emerald-200 bg-emerald-50 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <div>
              <h1 className="font-display text-2xl font-bold text-[#4A0815]">
                Sign in to your portal
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Choose your role to continue securely.
              </p>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {(['DONOR', 'ORGANIZER', 'ADMIN'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleTab(r)}
                    className={`py-2 text-xs font-semibold rounded-md border transition-colors ${
                      roleTab === r
                        ? 'border-[#7A0C18] bg-[#FFE4EC] text-[#7A0C18]'
                        : 'border-[#F4C8D6] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {r === 'DONOR' ? 'Donor' : r === 'ORGANIZER' ? 'Organizer' : 'Admin'}
                  </button>
                ))}
              </div>

              {roleTab === 'ADMIN' && adminSetupRequired ? (
                <form onSubmit={handleAdminSetup} className="mt-6 space-y-4">
                  <div className="p-3 rounded-md bg-[#FFE4EC] border border-[#F9B8CB] text-xs text-[#4A0815] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>
                      First-time setup: create the single Administrator account for this DonorCircle server. Once created, public admin setup is permanently locked.
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="a-name">
                      Administrator Name
                    </label>
                    <input id="a-name" required value={setupName} onChange={(e) => setSetupName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="a-email">
                      Administrator Email
                    </label>
                    <input id="a-email" type="email" required value={setupEmail} onChange={(e) => setSetupEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="admin@organization.org" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="a-mobile">
                      Mobile Number
                    </label>
                    <input id="a-mobile" required value={setupMobile} onChange={(e) => setSetupMobile(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="10-digit mobile number" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="a-pass">
                        Password
                      </label>
                      <input id="a-pass" type="password" required minLength={8} value={setupPassword} onChange={(e) => setSetupPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" placeholder="8+ chars, letters & numbers" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="a-conf">
                        Confirm Password
                      </label>
                      <input id="a-conf" type="password" required value={setupConfirm} onChange={(e) => setSetupConfirm(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-md bg-[#4A0815] text-white text-sm font-semibold hover:bg-[#2B040D] disabled:opacity-50"
                  >
                    {submitting ? 'Configuring...' : 'Create & Lock Admin Account'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="l-email">
                      Email Address
                    </label>
                    <input
                      id="l-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      placeholder="you@example.org"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="l-pass">
                      Password
                    </label>
                    <input
                      id="l-pass"
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      placeholder="Enter your password"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710] disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Signing in...' : `Sign In as ${roleTab === 'DONOR' ? 'Donor' : roleTab === 'ORGANIZER' ? 'Organizer' : 'Admin'}`}
                  </button>
                  {roleTab === 'ORGANIZER' && (
                    <p className="text-xs text-slate-500 text-center">
                      New organizer applications must be approved by the Administrator before signing in.
                    </p>
                  )}
                  {roleTab === 'ADMIN' && (
                    <p className="text-xs text-slate-500 text-center">
                      Single administrator access only. Public admin registration is disabled.
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {mode === 'register-donor' && (
            <form onSubmit={handleDonorRegister} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#4A0815]">Donor Registration</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Your phone number and home address are kept strictly private.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-name">Full Name</label>
                  <input id="d-name" required value={dFullName} onChange={(e) => setDFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-email">Email Address</label>
                  <input id="d-email" type="email" required value={dEmail} onChange={(e) => setDEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-mob">Mobile Number</label>
                  <input id="d-mob" required value={dMobile} onChange={(e) => setDMobile(e.target.value)} placeholder="10-digit number" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-dob">Date of Birth</label>
                  <input id="d-dob" type="date" required value={dDob} onChange={(e) => setDDob(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-bg">Blood Group</label>
                  <select id="d-bg" value={dBloodGroup} onChange={(e) => setDBloodGroup(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-gen">Gender (Optional)</label>
                  <select id="d-gen" value={dGender} onChange={(e) => setDGender(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">Prefer not to say</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Non-binary">Non-binary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-city">City</label>
                  <input id="d-city" required value={dCity} onChange={(e) => setDCity(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-area">Area / Locality</label>
                  <input id="d-area" required value={dArea} onChange={(e) => setDArea(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-addr">Address (Optional)</label>
                <input id="d-addr" value={dAddress} onChange={(e) => setDAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-pass">Password</label>
                  <input id="d-pass" type="password" required minLength={8} value={dPassword} onChange={(e) => setDPassword(e.target.value)} placeholder="Min 8 chars, letter + number" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="d-conf">Confirm Password</label>
                  <input id="d-conf" type="password" required value={dConfirm} onChange={(e) => setDConfirm(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                <input type="checkbox" checked={dConsent} onChange={(e) => setDConsent(e.target.checked)} className="mt-0.5 rounded border-slate-300" />
                <span>I consent to the DonorCircle privacy policy and understand that medical eligibility is determined solely by qualified medical professionals at the donation camp.</span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#7A0C18] text-white text-sm font-semibold hover:bg-[#520710] disabled:opacity-50"
              >
                {submitting ? 'Creating Account...' : 'Create Donor Account'}
              </button>
            </form>
          )}

          {mode === 'register-organizer' && (
            <form onSubmit={handleOrganizerRegister} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#4A0815]">Camp Organizer Application</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Applications stay pending until reviewed and approved by the Platform Administrator.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-name">Organization Name</label>
                  <input id="o-name" required value={oName} onChange={(e) => setOName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-contact">Contact Person</label>
                  <input id="o-contact" required value={oContact} onChange={(e) => setOContact(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-email">Official Email</label>
                  <input id="o-email" type="email" required value={oEmail} onChange={(e) => setOEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-mob">Mobile Number</label>
                  <input id="o-mob" required value={oMobile} onChange={(e) => setOMobile(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-type">Organization Type</label>
                  <select id="o-type" value={oType} onChange={(e) => setOType(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    {ORG_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-lic">Registration / License Ref.</label>
                  <input id="o-lic" value={oLicense} onChange={(e) => setOLicense(e.target.value)} placeholder="Optional where applicable" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-city">City</label>
                  <input id="o-city" required value={oCity} onChange={(e) => setOCity(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-addr">Full Address</label>
                  <input id="o-addr" required value={oAddress} onChange={(e) => setOAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-pass">Password</label>
                  <input id="o-pass" type="password" required minLength={8} value={oPassword} onChange={(e) => setOPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="o-conf">Confirm Password</label>
                  <input id="o-conf" type="password" required value={oConfirm} onChange={(e) => setOConfirm(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#4A0815] text-white text-sm font-semibold hover:bg-[#2B040D] disabled:opacity-50"
              >
                {submitting ? 'Submitting Application...' : 'Submit Organizer Application'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
