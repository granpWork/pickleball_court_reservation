import React from 'react';
import {
  BarChart3,
  MapPin,
  LayoutDashboard,
  Building2,
  Clock,
  Globe,
  FileText,
  Tag,
  Users,
  Link2,
  Settings,
  User,
  DollarSign,
  ChevronDown,
  ArrowLeft,
  LogOut,
  LifeBuoy,
  ImageIcon,
  Zap,
  Lock,
  Calendar,
  Cpu,
  Grid3X3,
  MessageSquare,
  Trophy,
  X,
} from 'lucide-react';
import {
  type AdminTab,
  type AdminSettingsSubTab,
  type AdminCourtsSubTab,
  type AdminBookingsSubTab,
  type AdminIntegrationsSubTab,
  type Company,
  getUserEffectivePermissions,
  isSubscriptionExpired,
} from './adminTypes';

interface AdminSidebarProps {
  activeTab: AdminTab;
  setActiveTab: (tab: AdminTab) => void;
  isSuperAdmin: boolean;
  companies?: Company[];
  selectedCompanyFilter?: string | null;
  onSelectCompanyFilter?: (companyId: string | null) => void;
  courtsSubTab?: AdminCourtsSubTab;
  setCourtsSubTab?: (subTab: AdminCourtsSubTab) => void;
  bookingsSubTab?: AdminBookingsSubTab;
  setBookingsSubTab?: (subTab: AdminBookingsSubTab) => void;
  settingsSubTab: AdminSettingsSubTab;
  setSettingsSubTab: (subTab: AdminSettingsSubTab) => void;
  settingsSubMenuOpen: boolean;
  setSettingsSubMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  integrationsSubTab?: AdminIntegrationsSubTab;
  setIntegrationsSubTab?: (subTab: AdminIntegrationsSubTab) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  setView?: (view: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'profile' | any) => void;
  user?: { name?: string; email?: string; role?: string; isAdmin?: boolean } | null;
  currentCompany?: any;
  onLogout?: () => void;
  onOpenSupportModal?: () => void;
  onOpenClientTicketsModal?: () => void;
  courtsCount?: number;
  bookingsCount?: number;
  pendingBookingsCount?: number;
  companiesCount?: number;
  pendingCompaniesCount?: number;
  pendingVerificationCount?: number;
  openPlayCount?: number;
  tournamentsCount?: number;
  personalAccountsCount?: number;
  bookingLeadTimeMinutes?: number;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeTab,
  setActiveTab,
  isSuperAdmin,
  companies = [],
  selectedCompanyFilter = null,
  onSelectCompanyFilter,
  courtsSubTab = 'list',
  setCourtsSubTab = () => {},
  bookingsSubTab = 'list',
  setBookingsSubTab = () => {},
  settingsSubTab,
  setSettingsSubTab,
  settingsSubMenuOpen,
  setSettingsSubMenuOpen,
  integrationsSubTab: _integrationsSubTab = 'google_ai',
  setIntegrationsSubTab: _setIntegrationsSubTab = () => {},
  mobileMenuOpen,
  setMobileMenuOpen,
  setView,
  user,
  currentCompany,
  onLogout,
  onOpenSupportModal,
  onOpenClientTicketsModal,
  courtsCount: _courtsCount = 0,
  bookingsCount: _bookingsCount = 0,
  pendingBookingsCount: _pendingBookingsCount = 0,
  companiesCount: _companiesCount = 0,
  pendingCompaniesCount: _pendingCompaniesCount = 0,
  pendingVerificationCount = 0,
  openPlayCount: _openPlayCount = 0,
  tournamentsCount = 0,
  personalAccountsCount: _personalAccountsCount = 0,
  bookingLeadTimeMinutes: _bookingLeadTimeMinutes = 30,
}) => {
  const [supportSubMenuOpen, setSupportSubMenuOpen] = React.useState(false);
  const [courtsSubMenuOpen, setCourtsSubMenuOpen] = React.useState(activeTab === 'courts');
  const [bookingsSubMenuOpen, setBookingsSubMenuOpen] = React.useState(activeTab === 'bookings');

  // Keep submenus open for whichever tab is active
  React.useEffect(() => {
    if (activeTab === 'bookings') setBookingsSubMenuOpen(true);
    if (activeTab === 'courts') setCourtsSubMenuOpen(true);
    if (activeTab === 'integrations' || activeTab === 'settings') setSettingsSubMenuOpen(true);
  }, [activeTab, setSettingsSubMenuOpen]);
  const isClientAdminRole = user?.role === 'client_admin';
  const isManagerRole = user?.role === 'manager';

  const effectivePerms = getUserEffectivePermissions(user as any);

  const canManageVouchers = isSuperAdmin || effectivePerms.canManageVouchers !== false;
  const canViewFinancials = isSuperAdmin || effectivePerms.canViewFinancials !== false;
  const canManageTeam = isSuperAdmin || effectivePerms.canManageTeam === true;

  const isTrialOrSubExpired = !isSuperAdmin && isSubscriptionExpired(currentCompany || user as any);

  const handleTabClick = (tab: AdminTab) => {
    if (isTrialOrSubExpired && tab !== 'users' && tab !== 'checkouts' && tab !== 'settings') {
      return;
    }
    setActiveTab(tab);
    if (isTrialOrSubExpired && tab === 'settings') {
      setSettingsSubTab('subscription');
      setSettingsSubMenuOpen(true);
    }
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[260px] bg-slate-900/40 backdrop-blur-md border-r border-dark-border flex flex-col justify-between transition-transform duration-300 transform ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 px-3 py-4 overflow-y-auto">
          {/* Logo Branding */}
          <div 
            onClick={() => {
              window.history.pushState({}, '', '/');
              if (setView) setView('landing');
            }}
            className="flex items-center gap-2.5 px-1.5 mb-4 cursor-pointer group"
          >
            <div className="relative">
              <svg className="w-7 h-7 text-brand-lime transition-transform duration-500 group-hover:rotate-90" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
                <circle cx="12" cy="12" r="0.75" />
                <circle cx="8" cy="8" r="0.75" />
                <circle cx="16" cy="8" r="0.75" />
                <circle cx="8" cy="16" r="0.75" />
                <circle cx="16" cy="16" r="0.75" />
              </svg>
              <div className="absolute inset-0 bg-brand-lime/25 blur-md rounded-full -z-10 group-hover:bg-brand-lime/40 transition"></div>
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-white group-hover:text-brand-lime transition-colors">
                Booking <span className="text-brand-lime">PickleCourt</span>
              </h1>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">Admin Panel</p>
            </div>
          </div>

          {/* Quick Back to Public Site CTA */}
          <button
            onClick={() => {
              window.history.pushState({}, '', '/');
              if (setView) setView('landing');
            }}
            className="mb-3 w-full py-2 px-3 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-300 hover:text-white transition-all text-[13px] font-semibold flex items-center justify-between cursor-pointer group"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-brand-lime group-hover:rotate-12 transition-transform" />
              <span>View Public Site</span>
            </span>
            <ArrowLeft className="w-3 h-3 text-slate-500 rotate-180 group-hover:translate-x-0.5 transition-transform" />
          </button>

          {/* Super Admin Company Filter in Sidebar */}
          {isSuperAdmin && companies.length > 0 && (
            <div className="mb-4 p-2.5 rounded-xl border border-slate-800/80 bg-slate-900/80 shadow-md">
              <div className="flex items-center justify-between mb-1.5 px-0.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-brand-lime" /> Company Filter
                </span>
                {selectedCompanyFilter && (
                  <button
                    type="button"
                    onClick={() => onSelectCompanyFilter?.(null)}
                    title="Clear Company Filter"
                    className="text-[10px] text-slate-400 hover:text-white flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
              <div className="relative">
                <select
                  value={selectedCompanyFilter || 'all'}
                  onChange={(e) => onSelectCompanyFilter?.(e.target.value === 'all' ? null : e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 text-white rounded-lg text-xs font-semibold px-2.5 py-2 focus:outline-none focus:border-brand-lime cursor-pointer appearance-none pr-7 transition-colors"
                >
                  <option value="all" className="bg-slate-950 text-white">🌐 All Companies (Global)</option>
                  {companies
                    .filter((c) => c && c.name && c.name.trim().toLowerCase() !== 'picklepoint venue' && c.name.trim().toLowerCase() !== 'book picklecourt venue')
                    .map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-950 text-white">
                      🏢 {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Navigation Links */}
          <nav className="space-y-1">
            <button
              onClick={() => handleTabClick('dashboard')}
              disabled={isTrialOrSubExpired}
              title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                isTrialOrSubExpired
                  ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                  : activeTab === 'dashboard'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4" />
                <span>Dashboard</span>
              </div>
              {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
            </button>

            {/* Courts Main Button with Submenu */}
            <div className="space-y-1">
              <button
                onClick={() => {
                  setCourtsSubMenuOpen(!courtsSubMenuOpen);
                }}
                disabled={isTrialOrSubExpired}
                title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                  isTrialOrSubExpired
                    ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                    : activeTab === 'courts'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`p-1 rounded-lg transition-colors ${activeTab === 'courts' ? 'bg-slate-950/20 text-slate-950' : 'bg-brand-lime/15 text-brand-lime border border-brand-lime/30'}`}>
                    <MapPin className="w-4 h-4" />
                  </span>
                  <span>Courts</span>
                </div>
                <div className="flex items-center gap-1">
                  {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 flex-shrink-0" />}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${courtsSubMenuOpen ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {/* Submenu for Courts */}
              {courtsSubMenuOpen && (
                <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-slate-800 ml-3">
                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => {
                      if (!isTrialOrSubExpired) {
                        setActiveTab('courts');
                        setCourtsSubTab('list');
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'courts' && courtsSubTab === 'list'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Courts List</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  {!isSuperAdmin && (
                    <button
                      type="button"
                      disabled={isTrialOrSubExpired}
                      onClick={() => {
                        if (!isTrialOrSubExpired) {
                          setActiveTab('courts');
                          setCourtsSubTab('manual_booking');
                          setMobileMenuOpen(false);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                        isTrialOrSubExpired
                          ? 'opacity-40 cursor-not-allowed text-slate-600'
                          : activeTab === 'courts' && courtsSubTab === 'manual_booking'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-brand-lime" />
                        <span>Manual Booking</span>
                      </div>
                      {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={() => handleTabClick('openplay')}
              disabled={isTrialOrSubExpired}
              title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                isTrialOrSubExpired
                  ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                  : activeTab === 'openplay'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={`p-1 rounded-lg transition-colors ${activeTab === 'openplay' ? 'bg-slate-950/20 text-slate-950' : 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'}`}>
                  <Globe className="w-4 h-4" />
                </span>
                <span>Open Play</span>
              </div>
              {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
            </button>

            {(isSuperAdmin || effectivePerms.canManageTournaments !== false) && (
              <button
                onClick={() => handleTabClick('tournaments')}
                disabled={isTrialOrSubExpired}
                title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                  isTrialOrSubExpired
                    ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                    : activeTab === 'tournaments'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`p-1 rounded-lg transition-colors ${activeTab === 'tournaments' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'}`}>
                    <Trophy className="w-4 h-4" />
                  </span>
                  <span>Tournaments</span>
                </div>
                {tournamentsCount > 0 && (
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${activeTab === 'tournaments' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                    {tournamentsCount}
                  </span>
                )}
                {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
              </button>
            )}

            {/* Reservations Main Button with Submenu */}
            <div className="space-y-1">
              <button
                onClick={() => {
                  setBookingsSubMenuOpen(!bookingsSubMenuOpen);
                }}
                disabled={isTrialOrSubExpired}
                title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                  isTrialOrSubExpired
                    ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                    : activeTab === 'bookings'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`p-1 rounded-lg transition-colors ${activeTab === 'bookings' ? 'bg-slate-950/20 text-slate-950' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'}`}>
                    <LayoutDashboard className="w-4 h-4" />
                  </span>
                  <span>Reservations</span>
                </div>
                <div className="flex items-center gap-1">
                  {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 flex-shrink-0" />}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${bookingsSubMenuOpen ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {/* Submenu for Reservations */}
              {bookingsSubMenuOpen && (
                <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-slate-800 ml-3">
                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => {
                      if (!isTrialOrSubExpired) {
                        setActiveTab('bookings');
                        setBookingsSubTab('list');
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'bookings' && bookingsSubTab === 'list'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Reservation List</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => {
                      if (!isTrialOrSubExpired) {
                        setActiveTab('bookings');
                        setBookingsSubTab('calendar');
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'bookings' && bookingsSubTab === 'calendar'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-brand-lime" />
                      <span>Calendar View</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>
                </div>
              )}
            </div>

            {isSuperAdmin && (
              <button
                onClick={() => handleTabClick('companies')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                  activeTab === 'companies'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4" />
                  <span>Companies</span>
                </div>
                {_pendingCompaniesCount > 0 && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-red-500 text-white animate-pulse">
                    {_pendingCompaniesCount}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => handleTabClick('checkouts')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                activeTab === 'checkouts'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4" />
                <span>Checkouts</span>
              </div>
              {pendingVerificationCount > 0 && (
                <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-red-500 text-white animate-pulse">
                  {pendingVerificationCount}
                </span>
              )}
            </button>

            <button
              onClick={() => handleTabClick('match_matrix')}
              disabled={isTrialOrSubExpired}
              title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                isTrialOrSubExpired
                  ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                  : activeTab === 'match_matrix'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={`p-1 rounded-lg transition-colors ${activeTab === 'match_matrix' ? 'bg-slate-950/20 text-slate-950' : 'bg-purple-500/15 text-purple-400 border border-purple-500/30'}`}>
                  <Grid3X3 className="w-4 h-4" />
                </span>
                <span>Match Matrix</span>
              </div>
              {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
            </button>

            {(isClientAdminRole || canManageTeam || isSuperAdmin) && (
              <button
                onClick={() => handleTabClick('team')}
                disabled={isTrialOrSubExpired}
                title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                  isTrialOrSubExpired
                    ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                    : activeTab === 'team'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-brand-lime" />
                  <span>Team & Staff</span>
                </div>
                {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
              </button>
            )}

            {canManageVouchers && (
              <button
                onClick={() => handleTabClick('vouchers')}
                disabled={isTrialOrSubExpired}
                title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                  isTrialOrSubExpired
                    ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                    : activeTab === 'vouchers'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Tag className="w-4 h-4" />
                  <span>Vouchers</span>
                </div>
                {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
              </button>
            )}

            <button
              onClick={() => handleTabClick('shortener')}
              disabled={isTrialOrSubExpired}
              title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                isTrialOrSubExpired
                  ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                  : activeTab === 'shortener'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Link2 className="w-4 h-4" />
                <span>URL Shortener</span>
              </div>
              {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
            </button>

            <button
              onClick={() => handleTabClick('image_converter')}
              disabled={isTrialOrSubExpired}
              title={isTrialOrSubExpired ? 'Subscription Expired - Access Locked' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all text-left ${
                isTrialOrSubExpired
                  ? 'opacity-40 cursor-not-allowed text-slate-600 bg-slate-900/20'
                  : activeTab === 'image_converter'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold cursor-pointer'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ImageIcon className="w-4 h-4 text-emerald-400" />
                <span>Image Converter</span>
              </div>
              {isTrialOrSubExpired && <Lock className="w-3.5 h-3.5 text-amber-400/80 ml-auto flex-shrink-0" />}
            </button>

            <button
              onClick={() => handleTabClick('users')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                activeTab === 'users'
                  ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4" />
                <span>Users</span>
              </div>
            </button>

            {isSuperAdmin && (
              <button
                onClick={() => handleTabClick('service_fee')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                  activeTab === 'service_fee'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <DollarSign className="w-4 h-4" />
                  <span>Service Fee</span>
                </div>
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => handleTabClick('support')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                  activeTab === 'support'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <LifeBuoy className="w-4 h-4 text-brand-lime" />
                  <span>Support Inquiries</span>
                </div>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-red-500/20 text-red-400 border border-red-500/30 uppercase tracking-wider">
                  Inbox
                </span>
              </button>
            )}

            {/* Settings Main Button with Submenu */}
            <div className="space-y-1">
              <button
                onClick={() => {
                  setSettingsSubMenuOpen(!settingsSubMenuOpen);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold transition-all cursor-pointer text-left ${
                  activeTab === 'settings'
                    ? 'bg-brand-lime text-dark-bg shadow-md shadow-brand-lime/10 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                </div>
                <div className="flex items-center">
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${settingsSubMenuOpen ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {/* Submenu for Settings */}
              {settingsSubMenuOpen && (
                <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-slate-800 ml-3">
                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('profile'); setMobileMenuOpen(false); } }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'settings' && settingsSubTab === 'profile'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5" />
                      <span>My Profile</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('organization'); setMobileMenuOpen(false); } }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'settings' && settingsSubTab === 'organization'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Facility</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  {canManageTeam && (
                    <button
                      type="button"
                      disabled={isTrialOrSubExpired}
                      onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('team'); setMobileMenuOpen(false); } }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                        isTrialOrSubExpired
                          ? 'opacity-40 cursor-not-allowed text-slate-600'
                          : activeTab === 'settings' && settingsSubTab === 'team'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5" />
                        <span>Team & Access</span>
                      </div>
                      {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('policies'); setMobileMenuOpen(false); } }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'settings' && settingsSubTab === 'policies'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Venue Rules</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  {canViewFinancials && (
                    <button
                      type="button"
                      disabled={isTrialOrSubExpired}
                      onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('gcash'); setMobileMenuOpen(false); } }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                        isTrialOrSubExpired
                          ? 'opacity-40 cursor-not-allowed text-slate-600'
                          : activeTab === 'settings' && settingsSubTab === 'gcash'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5" />
                        <span>GCash Accounts</span>
                      </div>
                      {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isTrialOrSubExpired}
                    onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('lead_time'); setMobileMenuOpen(false); } }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                      isTrialOrSubExpired
                        ? 'opacity-40 cursor-not-allowed text-slate-600'
                        : activeTab === 'settings' && settingsSubTab === 'lead_time'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Booking Lead Time</span>
                    </div>
                    {isTrialOrSubExpired && <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setActiveTab('settings'); setSettingsSubTab('subscription'); setMobileMenuOpen(false); }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer text-left ${
                      activeTab === 'settings' && settingsSubTab === 'subscription'
                        ? 'text-brand-lime bg-brand-lime/10 font-bold'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>Subscription & License</span>
                    </div>
                    {isTrialOrSubExpired && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase">
                        Renew
                      </span>
                    )}
                  </button>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => { setActiveTab('settings'); setSettingsSubTab('service_fee'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer text-left ${
                        activeTab === 'settings' && settingsSubTab === 'service_fee'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Service Fee</span>
                    </button>
                  )}

                  {(isClientAdminRole || isManagerRole) && (
                    <button
                      type="button"
                      disabled={isTrialOrSubExpired}
                      onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('integrations'); setMobileMenuOpen(false); } }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                        isTrialOrSubExpired
                          ? 'opacity-40 cursor-not-allowed text-slate-600'
                          : activeTab === 'settings' && settingsSubTab === 'integrations'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Cpu className="w-3.5 h-3.5 text-purple-400" />
                        <span>Integrations</span>
                      </div>
                      {isTrialOrSubExpired ? (
                        <Lock className="w-3 h-3 text-amber-400/80 ml-auto flex-shrink-0" />
                      ) : (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          AI
                        </span>
                      )}
                    </button>
                  )}

                  {(isClientAdminRole || isManagerRole || isSuperAdmin) && (
                    <button
                      type="button"
                      disabled={isTrialOrSubExpired}
                      onClick={() => { if (!isTrialOrSubExpired) { setActiveTab('settings'); setSettingsSubTab('messenger'); setMobileMenuOpen(false); } }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all text-left ${
                        isTrialOrSubExpired
                          ? 'opacity-40 cursor-not-allowed text-slate-600'
                          : activeTab === 'settings' && settingsSubTab === 'messenger'
                          ? 'text-brand-lime bg-brand-lime/10 font-bold cursor-pointer'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                        <span>Messenger Templates</span>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Contact Support Side Menu Item with Submenu */}
            {(isClientAdminRole || isManagerRole) && (
              <div className="space-y-1 mt-3">
                <button
                  type="button"
                  onClick={() => setSupportSubMenuOpen(!supportSubMenuOpen)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[14px] font-semibold text-slate-300 hover:text-brand-lime hover:bg-slate-800/60 transition-all cursor-pointer text-left border border-slate-800/80 bg-slate-900/40 shadow-sm group"
                >
                  <div className="flex items-center gap-2.5">
                    <LifeBuoy className="w-4 h-4 text-brand-lime group-hover:rotate-45 transition-transform" />
                    <span className="font-bold">Contact Support</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-brand-lime/10 text-brand-lime border border-brand-lime/20 uppercase tracking-wider">
                      Help
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${supportSubMenuOpen ? 'rotate-180' : ''}`} />
                  </div>
                </button>

                {/* Submenu Items */}
                {supportSubMenuOpen && (
                  <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-slate-800 ml-3 animate-fade-in">
                    {onOpenSupportModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSupportModal();
                          setMobileMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold text-slate-300 hover:text-brand-lime hover:bg-slate-800/40 transition-all cursor-pointer text-left"
                      >
                        <LifeBuoy className="w-3.5 h-3.5 text-brand-lime" />
                        <span>Submit Support Concern</span>
                      </button>
                    )}

                    {onOpenClientTicketsModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenClientTicketsModal();
                          setMobileMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold text-slate-300 hover:text-brand-lime hover:bg-slate-800/40 transition-all cursor-pointer text-left"
                      >
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>My Support Tickets</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        {/* User Profile & Logout at Bottom */}
        <div className="p-3 border-t border-dark-border bg-slate-950/20">
          <div className="flex items-center justify-between gap-2">
            <div
              onClick={() => { setActiveTab('settings'); setSettingsSubTab('profile'); setMobileMenuOpen(false); }}
              className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer group"
              title={`View Profile (${user?.email || ''})`}
            >
              <div className="w-8 h-8 rounded-full bg-slate-900 border border-dark-border flex items-center justify-center text-brand-lime font-extrabold uppercase text-xs flex-shrink-0 group-hover:border-brand-lime transition-colors">
                {user?.name?.slice(0, 2) || 'AD'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="font-extrabold text-white text-xs truncate group-hover:text-brand-lime transition-colors">
                    {user?.name || 'Admin User'}
                  </div>
                  <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase flex-shrink-0 ${
                    isSuperAdmin
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : user?.role === 'manager'
                      ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                      : user?.role === 'editor'
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      : 'bg-brand-lime/15 text-brand-lime border border-brand-lime/30'
                  }`}>
                    {isSuperAdmin
                      ? 'Super'
                      : user?.role === 'manager'
                      ? 'Manager'
                      : user?.role === 'editor'
                      ? 'Editor'
                      : 'Owner'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5 font-medium" title={user?.email || ''}>
                  {user?.email || ''}
                </div>
              </div>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                title="Log Out"
                className="p-1.5 rounded-lg bg-red-950/20 border border-red-900/30 text-red-400 hover:bg-red-600 hover:text-white transition-all cursor-pointer flex-shrink-0 flex items-center justify-center shadow-md hover:shadow-red-600/20"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
