import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Building2,
  Search,
  List,
  LayoutGrid,
  Eye,
  EyeOff,
  X,
  ExternalLink,
  QrCode,
  Check,
  Share2,
} from 'lucide-react';
import { type Court, type Booking, type UserPermissions, type GcashAccount, type AdminCourtsSubTab, type Company, type UserAccount, isCourtAssociatedWithCompany } from '../adminTypes';
import { type OpenPlayEvent } from '../../OpenPlayDetails';
import { AdminCourtDetails } from './AdminCourtDetails';
import { CourtQrModal } from '../modals/CourtQrModal';
import { AdminManualBookingModal } from '../modals/AdminManualBookingModal';

interface AdminCourtsTabProps {
  courts: Court[];
  bookings?: Booking[];
  openPlayEvents?: OpenPlayEvent[];
  myCompany?: Company | null;
  companies?: Company[];
  users?: UserAccount[];
  isSuperAdmin?: boolean;
  selectedCompanyFilter?: string | null;
  onSelectCompanyFilter?: (companyId: string | null) => void;
  courtsSubTab?: AdminCourtsSubTab;
  manualBookingInitialParams?: {
    courtId?: string;
    date?: string;
    slots?: string[];
  } | null;
  onSaveManualBooking?: (booking: Partial<Booking>) => Promise<void> | void;
  isSubmittingManualBooking?: boolean;
  onOpenCreateCourtModal: () => void;
  onOpenEditCourtModal?: (court: Court) => void;
  onDeleteCourt?: (courtId: string) => void;
  onTogglePublishCourt?: (courtId: string, currentPublished: boolean) => void;
  onSelectCourtDetails?: (courtId: string) => void;
  onOpenManualBookingModal?: () => void;
  gcashAccounts?: GcashAccount[];
  userPermissions?: UserPermissions;
}

export const AdminCourtsTab: React.FC<AdminCourtsTabProps> = ({
  courts,
  bookings = [],
  openPlayEvents = [],
  myCompany = null,
  companies = [],
  users = [],
  isSuperAdmin = false,
  selectedCompanyFilter = null,
  onSelectCompanyFilter: _onSelectCompanyFilter,
  courtsSubTab = 'list',
  manualBookingInitialParams = null,
  onSaveManualBooking,
  isSubmittingManualBooking = false,
  onOpenCreateCourtModal,
  onOpenEditCourtModal,
  onDeleteCourt,
  onTogglePublishCourt,
  onSelectCourtDetails: _onSelectCourtDetails,
  onOpenManualBookingModal,
  gcashAccounts = [],
  userPermissions,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrgFilter, setSelectedOrgFilter] = useState<string>(() => selectedCompanyFilter || 'all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCourtForDetails, setSelectedCourtForDetails] = useState<Court | null>(null);
  const [qrModalState, setQrModalState] = useState<{ isOpen: boolean; court: Court | null }>({ isOpen: false, court: null });
  const [copiedCourtId, setCopiedCourtId] = useState<string | null>(null);

  // Sync internal filter state when external selectedCompanyFilter changes
  useEffect(() => {
    if (selectedCompanyFilter !== undefined) {
      setSelectedOrgFilter(selectedCompanyFilter || 'all');
    }
  }, [selectedCompanyFilter]);

  // Restore selected court details view on initial load ONLY if court_id is in URL, and handle popstate back button
  useEffect(() => {
    if (courts.length > 0 && !selectedCourtForDetails) {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const paramId = urlParams.get('court_id') || urlParams.get('courtId');
        if (paramId) {
          const matched = courts.find(c => c.id === paramId);
          if (matched) {
            setSelectedCourtForDetails(matched);
          }
        }
      } catch (e) {}
    }
  }, [courts, selectedCourtForDetails]);

  useEffect(() => {
    const syncStateFromUrl = () => {
      if (courts.length > 0) {
        try {
          const urlParams = new URLSearchParams(window.location.search);
          const paramId = urlParams.get('court_id') || urlParams.get('courtId');
          if (paramId) {
            const matched = courts.find(c => c.id === paramId);
            if (matched) {
              setSelectedCourtForDetails(matched);
              return;
            }
          }
          setSelectedCourtForDetails(null);
        } catch (e) {}
      }
    };

    window.addEventListener('popstate', syncStateFromUrl);
    return () => window.removeEventListener('popstate', syncStateFromUrl);
  }, [courts]);

  // Keep selectedCourtForDetails in sync with updated court object props
  useEffect(() => {
    if (selectedCourtForDetails) {
      const updated = courts.find(c => c.id === selectedCourtForDetails.id);
      if (updated && updated !== selectedCourtForDetails) {
        setSelectedCourtForDetails(updated);
      }
    }
  }, [courts, selectedCourtForDetails]);

  if (courtsSubTab === 'manual_booking') {
    return (
      <AdminManualBookingModal
        isEmbedded={true}
        courts={courts}
        existingBookings={bookings}
        openPlayEvents={openPlayEvents}
        myCompany={myCompany}
        companies={companies}
        users={users}
        onSaveBooking={onSaveManualBooking || (async () => {})}
        isSubmitting={isSubmittingManualBooking}
        initialCourtId={manualBookingInitialParams?.courtId}
        initialDate={manualBookingInitialParams?.date}
        initialSlots={manualBookingInitialParams?.slots}
      />
    );
  }

  const handleCopyShareLink = (courtId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/?view=details&courtId=${courtId}`;
    navigator.clipboard.writeText(url);
    setCopiedCourtId(courtId);
    setTimeout(() => setCopiedCourtId(null), 2500);
  };

  const handleOpenQrModal = (court: Court, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setQrModalState({ isOpen: true, court });
  };

  const handleSetSelectedCourt = (court: Court | null) => {
    setSelectedCourtForDetails(court);
    if (court) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('court_id', court.id);
        window.history.pushState(null, '', url.toString());
      } catch (e) {}
    } else {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('court_id');
        url.searchParams.delete('courtId');
        window.history.pushState(null, '', url.toString());
      } catch (e) {}
    }
  };

  const handleSelectCourt = (court: Court) => {
    handleSetSelectedCourt(court);
  };

  if (selectedCourtForDetails) {
    return (
      <>
        <AdminCourtDetails
          court={selectedCourtForDetails}
          bookings={bookings}
          openPlayEvents={openPlayEvents}
          company={myCompany}
          onBack={() => handleSetSelectedCourt(null)}
          onOpenEditCourtModal={isSuperAdmin ? undefined : onOpenEditCourtModal}
          onDeleteCourt={isSuperAdmin ? undefined : onDeleteCourt}
          onTogglePublishCourt={isSuperAdmin ? undefined : onTogglePublishCourt}
          onOpenManualBookingModal={onOpenManualBookingModal}
          onCopyShareLink={(courtId) => handleCopyShareLink(courtId)}
          onOpenQrModal={(court) => handleOpenQrModal(court)}
          gcashAccounts={gcashAccounts}
        />

        <CourtQrModal
          isOpen={qrModalState.isOpen}
          onClose={() => setQrModalState({ isOpen: false, court: null })}
          court={qrModalState.court}
        />
      </>
    );
  }

  const effectiveFilter = selectedCompanyFilter !== undefined && selectedCompanyFilter !== null
    ? (selectedCompanyFilter || 'all')
    : selectedOrgFilter;

  const filteredCourts = courts.filter((c) => {
    if (isSuperAdmin && effectiveFilter !== 'all') {
      const targetComp = companies.find((comp) => comp.id === effectiveFilter);
      if (!targetComp || !isCourtAssociatedWithCompany(c, targetComp)) {
        return false;
      }
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.type && c.type.toLowerCase().includes(q)) ||
      (c.location && c.location.toLowerCase().includes(q)) ||
      (c.municipality && c.municipality.toLowerCase().includes(q)) ||
      (c.province && c.province.toLowerCase().includes(q)) ||
      (c.ownerCompanyName && c.ownerCompanyName.toLowerCase().includes(q)) ||
      (c.companyName && c.companyName.toLowerCase().includes(q))
    );
  });

  const DEFAULT_COURT_IMAGE = 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?q=80&w=800&auto=format&fit=crop';

  return (
    <div className="space-y-6 animate-fade-in text-left">
      {/* Filter & Search Action Bar Panel */}
      <div className="glass-panel border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        {/* Search Input Box */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search court name or type..."
            className="w-full pl-10 pr-9 py-2.5 bg-slate-900 border border-slate-800 text-slate-200 rounded-xl text-xs focus:outline-none focus:border-brand-lime transition-all placeholder-slate-500 font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 self-end md:self-auto flex-wrap">
          {/* LIST vs GRID View Mode Toggle Buttons */}
          <div className="flex gap-1 bg-slate-900/90 border border-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'list'
                  ? 'bg-slate-800 text-white font-extrabold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>LIST</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'grid'
                  ? 'bg-slate-800 text-white font-extrabold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>GRID</span>
            </button>
          </div>

          {/* Lime Green Create Court Button */}
          {userPermissions?.canManageCourts !== false && !isSuperAdmin && (
            <button
              onClick={onOpenCreateCourtModal}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/10"
            >
              <Plus className="w-4 h-4 text-dark-bg" />
              <span>Create Court</span>
            </button>
          )}
        </div>
      </div>

      {/* Content Display: Cards Grid View vs History Table List View */}
      {filteredCourts.length === 0 ? (
        <div className="glass-panel border border-slate-800 rounded-3xl p-12 text-center text-slate-400">
          <Building2 className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h4 className="text-base font-bold text-white mb-1">No Courts Found</h4>
          <p className="text-xs text-slate-400 mb-6">
            {searchQuery ? `No court listings match "${searchQuery}".` : 'Click "Create Court" above to add your facility court listings.'}
          </p>
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-800 text-white font-extrabold text-xs hover:bg-slate-700 transition-all cursor-pointer shadow-md"
            >
              <X className="w-4 h-4" />
              <span>Clear Search Filter</span>
            </button>
          ) : (
            <button
              onClick={onOpenCreateCourtModal}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs hover:bg-[#a6e224] transition-all cursor-pointer shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Court</span>
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID CARDS VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourts.map((c) => {
            const defaultImg =
              c.images && c.images.length > 0
                ? c.images[0]
                : DEFAULT_COURT_IMAGE;
            const isPublished = c.published !== false;
            const dayRate = c.dayPrice || 0;
            const nightRate = c.nightPrice || 0;
            const minPrice = dayRate && nightRate ? Math.min(dayRate, nightRate) : (dayRate || nightRate || 0);
            const maxPrice = Math.max(dayRate, nightRate);

            return (
              <div
                key={c.id}
                className="glass-panel border border-slate-800 rounded-3xl overflow-hidden hover:border-slate-700 transition-all flex flex-col justify-between group shadow-xl bg-slate-950/60"
              >
                <div
                  onClick={() => handleSelectCourt(c)}
                  className="cursor-pointer group/card"
                  title="Click to view court details"
                >
                  {/* Poster Image Container */}
                  <div className="relative w-full aspect-[16/9] bg-slate-900 overflow-hidden">
                    <img
                      src={defaultImg}
                      alt={c.name}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = DEFAULT_COURT_IMAGE; }}
                      className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500"
                    />

                    {/* Top Left Badge: Draft / Published */}
                    <div className="absolute top-3 left-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-normal uppercase tracking-wider shadow-md ${
                          isPublished
                            ? 'bg-emerald-500 text-dark-bg font-normal'
                            : 'bg-amber-400 text-dark-bg font-normal'
                        }`}
                      >
                        {isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>

                    {/* Bottom Right Rate Badge */}
                    <div className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700 text-brand-lime font-mono font-normal text-xs shadow-md">
                      {minPrice === maxPrice ? `₱${minPrice}/hr` : `₱${minPrice} - ₱${maxPrice}/hr`}
                    </div>
                  </div>

                  {/* Card Content Body */}
                  <div className="p-5 space-y-2">
                    <h3 className="text-lg font-normal text-white group-hover/card:text-brand-lime transition-colors">
                      {c.name}
                    </h3>

                    <p className="text-xs text-slate-400 font-normal">
                      {c.type || 'Painted Asphalt / Concrete (Outdoor)'}
                    </p>

                    {(c.location || c.companyAddress) && (
                      <p className="text-xs text-slate-300 font-normal flex items-center gap-1 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{c.location || c.companyAddress}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Actions Row */}
                <div className="px-5 py-3.5 border-t border-slate-800/80 flex items-center justify-between mt-auto">
                  <span className="text-xs font-normal text-slate-500 uppercase tracking-widest">
                    ACTIONS
                  </span>

                  <div className="flex items-center space-x-2">
                    {/* Copy Shareable Link */}
                    <button
                      type="button"
                      onClick={(e) => handleCopyShareLink(c.id, e)}
                      className={`p-2 rounded-xl bg-slate-900 border border-slate-800 transition-all cursor-pointer ${
                        copiedCourtId === c.id ? 'text-emerald-400 border-emerald-500/40' : 'text-slate-400 hover:text-brand-lime hover:border-slate-700'
                      }`}
                      title={copiedCourtId === c.id ? 'Link Copied!' : 'Share Court Link'}
                    >
                      {copiedCourtId === c.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-brand-lime" />}
                    </button>

                    {/* QR Code Modal Button */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenQrModal(c, e)}
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-brand-lime hover:text-white hover:border-brand-lime transition-all cursor-pointer"
                      title="View & Download Court QR Code"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>

                    {/* View Court Details Page Button */}
                    <button
                      type="button"
                      onClick={() => handleSelectCourt(c)}
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-brand-lime hover:text-white hover:border-brand-lime transition-all cursor-pointer"
                      title="View Court Details Page"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>

                    {/* Eye / EyeOff Toggle Publish Button */}
                    {!isSuperAdmin && onTogglePublishCourt && (
                      <button
                        type="button"
                        onClick={() => onTogglePublishCourt(c.id, isPublished)}
                        className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-all cursor-pointer"
                        title={isPublished ? 'Unpublish / Mark Draft' : 'Publish Court'}
                      >
                        {isPublished ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                      </button>
                    )}

                    {/* Edit Button */}
                    {!isSuperAdmin && onOpenEditCourtModal && (
                      <button
                        type="button"
                        onClick={() => onOpenEditCourtModal(c)}
                        className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-all cursor-pointer"
                        title="Edit Court"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}

                    {/* Delete Button */}
                    {!isSuperAdmin && onDeleteCourt && (
                      <button
                        type="button"
                        onClick={() => onDeleteCourt(c.id)}
                        className="p-2 rounded-xl bg-red-950/20 border border-red-900/30 text-red-400 hover:bg-red-900 hover:text-white transition-all cursor-pointer"
                        title="Delete Court"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST TABLE VIEW */
        <div className="glass-panel border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/80 border-b border-slate-800 text-slate-400 text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-4 px-6">Court Details</th>
                  <th className="py-4 px-6">Type & Surface</th>
                  <th className="py-4 px-6">Rates (Day / Night)</th>
                  <th className="py-4 px-6 text-center">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {filteredCourts.map((c) => {
                  const isPublished = c.published !== false;
                  return (
                    <tr key={c.id} className="hover:bg-slate-900/40 transition-colors">
                      <td
                        className="py-4 px-6 font-bold text-white cursor-pointer group/row"
                        onClick={() => handleSelectCourt(c)}
                        title="Click to view court details"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex-shrink-0">
                            <img
                              src={c.images?.[0] || 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?q=80&w=800&auto=format&fit=crop'}
                              alt={c.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <div className="font-extrabold text-white text-sm group-hover/row:text-brand-lime transition-colors">{c.name}</div>
                            <div className="text-slate-400 text-[11px] font-normal">{c.location || 'Venue Location'}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-6 font-medium text-slate-300">
                        {c.type || 'Standard Court'}
                      </td>

                      <td className="py-4 px-6 font-mono font-bold text-brand-lime">
                        ₱{c.dayPrice || 100} / ₱{c.nightPrice || 150} /hr
                      </td>

                      <td className="py-4 px-6 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                          isPublished ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}>
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            type="button"
                            onClick={(e) => handleCopyShareLink(c.id, e)}
                            className={`p-2 rounded-xl bg-slate-900 border border-slate-800 transition-all cursor-pointer ${
                              copiedCourtId === c.id ? 'text-emerald-400 border-emerald-500/40' : 'text-slate-400 hover:text-brand-lime'
                            }`}
                            title={copiedCourtId === c.id ? 'Link Copied!' : 'Share Court Link'}
                          >
                            {copiedCourtId === c.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-brand-lime" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleOpenQrModal(c, e)}
                            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-brand-lime hover:text-white transition-all cursor-pointer"
                            title="View & Download Court QR Code"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectCourt(c)}
                            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-brand-lime hover:text-white transition-all cursor-pointer"
                            title="View Court Details Page"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          {!isSuperAdmin && onTogglePublishCourt && (
                            <button
                              type="button"
                              onClick={() => onTogglePublishCourt(c.id, isPublished)}
                              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
                              title={isPublished ? 'Unpublish' : 'Publish'}
                            >
                              {isPublished ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-emerald-400" />}
                            </button>
                          )}
                          {!isSuperAdmin && onOpenEditCourtModal && (
                            <button
                              type="button"
                              onClick={() => onOpenEditCourtModal(c)}
                              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
                              title="Edit Court"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {!isSuperAdmin && onDeleteCourt && (
                            <button
                              type="button"
                              onClick={() => onDeleteCourt(c.id)}
                              className="p-2 rounded-xl bg-red-950/20 border border-red-900/30 text-red-400 hover:bg-red-900 hover:text-white transition-all cursor-pointer"
                              title="Delete Court"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shareable Court QR Code Modal */}
      <CourtQrModal
        isOpen={qrModalState.isOpen}
        onClose={() => setQrModalState({ isOpen: false, court: null })}
        court={qrModalState.court}
      />
    </div>
  );
};
