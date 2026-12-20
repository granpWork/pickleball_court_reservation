import React, { useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Search,
  Calendar,
  Clock,
  MapPin,
  Users,
  ShieldCheck,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import type { TournamentEvent, TournamentRegistration, TournamentType } from './admin/adminTypes';

interface TournamentsPageProps {
  onSelectTournament: (tournament: TournamentEvent) => void;
  onBack: () => void;
}

const TOURNAMENT_TYPES: ('all' | TournamentType)[] = [
  'all',
  'Mini Tournament',
  'Club Tournament',
  'Open / Major Tournament',
  'Charity / Exhibition',
];

export const TournamentsPage: React.FC<TournamentsPageProps> = ({
  onSelectTournament,
  onBack,
}) => {
  const [tournaments, setTournaments] = useState<TournamentEvent[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_tournaments');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_tournament_registrations');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TournamentType>('all');

  useEffect(() => {
    const load = async () => {
      if (!isFirebaseConfigured || !db) return;
      setLoading(true);
      try {
        const [tSnap, rSnap] = await Promise.all([
          getDocs(collection(db, 'tournaments')),
          getDocs(collection(db, 'tournament_registrations')),
        ]);
        const loadedT: TournamentEvent[] = [];
        tSnap.forEach((d) => loadedT.push({ ...(d.data() as TournamentEvent), id: d.id }));
        const loadedR: TournamentRegistration[] = [];
        rSnap.forEach((d) => loadedR.push({ ...(d.data() as TournamentRegistration), id: d.id }));
        if (loadedT.length > 0) {
          setTournaments(loadedT);
          try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(loadedT)); } catch (e) {}
        }
        if (loadedR.length > 0) {
          setRegistrations(loadedR);
          try { localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(loadedR)); } catch (e) {}
        }
      } catch (err) {
        console.warn('Failed to load tournaments from Firestore, using local cache:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const visibleTournaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tournaments
      .filter((t) => t.status === 'active')
      .filter((t) => {
        if (typeFilter !== 'all' && t.tournamentType !== typeFilter) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.tournamentType.toLowerCase().includes(q) ||
          (t.location || '').toLowerCase().includes(q) ||
          (t.companyName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
  }, [tournaments, searchQuery, typeFilter]);

  const formatTime12h = (timeStr?: string) => {
    if (!timeStr) return '';
    const [hStr, mStr] = timeStr.split(':');
    const h = parseInt(hStr, 10);
    if (Number.isNaN(h)) return timeStr;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mStr || '00'} ${ampm}`;
  };

  return (
    <section className="pt-28 pb-20 px-4 sm:px-6 max-w-7xl mx-auto min-h-screen text-left">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-bold text-slate-400 hover:text-brand-lime transition-colors mb-3 cursor-pointer"
          >
            &larr; Back to Home
          </button>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <Trophy className="w-8 h-8 text-brand-lime" />
            <span>Pickleball Tournaments</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Browse upcoming Mini Tournaments and Club Tournaments. Register solo (Singles) or with your +1 Partner (Doubles).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournaments..."
              className="pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime w-full sm:w-64"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TournamentType)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 focus:outline-none focus:border-brand-lime cursor-pointer"
          >
            {TOURNAMENT_TYPES.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'all' ? 'All Types' : opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && visibleTournaments.length === 0 ? (
        <div className="py-20 flex items-center justify-center text-slate-400 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-brand-lime" />
          <span className="text-sm">Loading tournaments...</span>
        </div>
      ) : visibleTournaments.length === 0 ? (
        <div className="glass-panel border border-slate-800 rounded-3xl p-12 text-center">
          <Trophy className="w-10 h-10 text-amber-400/60 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-white">No Live Tournaments Yet</h3>
          <p className="text-xs text-slate-400 mt-1">
            Check back soon for upcoming Mini Tournaments and Club Championships.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleTournaments.map((t) => {
            const filledSpots = registrations
              .filter((r) => r.tournamentId === t.id && r.status !== 'cancelled')
              .reduce((sum, r) => sum + (r.totalPlayers || 1), 0);

            return (
              <div
                key={t.id}
                onClick={() => onSelectTournament(t)}
                className="glass-panel border border-slate-800 hover:border-brand-lime/50 rounded-3xl p-5 flex flex-col justify-between transition-all cursor-pointer group bg-slate-900/40 shadow-xl"
              >
                <div>
                  <div className="w-full aspect-[16/9] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden relative mb-4">
                    {t.posterImageUrl ? (
                      <img src={t.posterImageUrl} alt={t.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-amber-400/40">
                        <Trophy className="w-10 h-10" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
                        {t.tournamentType}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 text-cyan-300 border border-cyan-500/40 text-[10px] font-black uppercase">
                        {t.matchFormat === 'doubles' ? 'Doubles (+1 Partner)' : 'Singles'}
                      </span>
                      {t.isDupr && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500 text-dark-bg text-[10px] font-black uppercase flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> DUPR Required
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="text-lg font-bold text-white group-hover:text-brand-lime transition-colors">{t.name}</h3>
                    <span className="px-2.5 py-1 rounded-xl bg-brand-lime/15 border border-brand-lime/30 text-brand-lime text-xs font-black shrink-0">
                      {t.entryPrice > 0 ? `₱${t.entryPrice.toLocaleString()}` : 'FREE'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-300 mb-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>{t.eventDate}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>{formatTime12h(t.startTime)} - {formatTime12h(t.endTime)}</span>
                    </div>
                    {t.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                        <span className="truncate">{t.location}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>{filledSpots} / {t.maxPlayers} Players</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-bold text-brand-lime">
                  <span>Register &amp; Checkout</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
