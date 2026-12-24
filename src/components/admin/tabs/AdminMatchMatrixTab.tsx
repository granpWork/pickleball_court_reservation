import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Grid3X3,
  Users,
  Plus,
  Calendar,
  Clock,
  Trophy,
  Trash2,
  Sparkles,
  Search,
  Play,
  RotateCcw,
  CheckCircle2,
  X,
  Layers,
  Zap,
  User,
  Star,
  AlertCircle,
  Building2,
  Copy,
} from 'lucide-react';
import {
  type Court,
  type UserPermissions,
  type OpenPlayMatchRosterItem,
  type TournamentEvent,
  type TournamentRegistration,
  type TeamScoringConfig,
  type OpenPlayMatch,
} from '../adminTypes';
import { type OpenPlayEvent, normalizeOpenPlayEvent } from '../../OpenPlayDetails';
import { AdminOpenPlayMatchManagement } from './AdminOpenPlayMatchManagement';
import { db, isFirebaseConfigured } from '../../../firebase';
import { doc, setDoc, deleteDoc, collection, query, where, getDocs, getDoc } from 'firebase/firestore';
import { DuprRatingBadge } from '../../../utils/duprColorUtils';

export interface AdminMatchMatrixTabProps {
  courts?: Court[];
  openPlayEvents?: OpenPlayEvent[];
  openPlayRegistrations?: any[];
  tournaments?: TournamentEvent[];
  tournamentRegistrations?: TournamentRegistration[];
  preselectedTournamentId?: string | null;
  onClearPreselectedTournament?: () => void;
  onRefreshEvents?: () => void;
  userPermissions?: UserPermissions;
  currentAdminEmail?: string;
  currentAdminName?: string;
  myCompany?: any;
  isSuperAdmin?: boolean;
  companies?: Array<{ id: string; name: string; logoUrl?: string; [key: string]: any }>;
}

export const AdminMatchMatrixTab: React.FC<AdminMatchMatrixTabProps> = ({
  courts = [],
  openPlayEvents = [],
  openPlayRegistrations = [],
  tournaments = [],
  tournamentRegistrations = [],
  preselectedTournamentId = null,
  onClearPreselectedTournament,
  onRefreshEvents,
  currentAdminEmail = 'admin@picklepoint.com',
  myCompany,
  isSuperAdmin = false,
  companies = [],
}) => {
  // Active Running Matrix
  const [activeMatrix, setActiveMatrix] = useState<OpenPlayEvent | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const urlMatrixId = params.get('matrixId') || params.get('matrix');
        const savedId = urlMatrixId || sessionStorage.getItem('picklepoint_active_matrix_id');
        if (savedId) {
          const savedMatricesStr = localStorage.getItem('picklepoint_match_matrices');
          const localList: OpenPlayEvent[] = savedMatricesStr ? JSON.parse(savedMatricesStr) : [];
          const combined = [...openPlayEvents, ...localList];
          const found = combined.find((m) => m.id === savedId);
          if (found) {
            // Guard: ensure found matrix belongs to myCompany if company is selected
            if (myCompany?.id && found.companyId && found.companyId !== myCompany.id) {
              return null;
            }
            return found;
          }
        }
      }
    } catch (e) {}
    return null;
  });

  // Reset activeMatrix if the selected company changes and matrix does not belong to it
  useEffect(() => {
    if (activeMatrix && myCompany?.id) {
      const belongs =
        activeMatrix.companyId === myCompany.id ||
        (!activeMatrix.companyId && activeMatrix.companyName?.toLowerCase() === myCompany.name?.toLowerCase()) ||
        openPlayEvents.some((e) => e.id === activeMatrix.id);
      if (!belongs) {
        setActiveMatrix(null);
      }
    }
  }, [myCompany?.id, myCompany?.name, activeMatrix, openPlayEvents]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft' | 'completed'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'matrices' | 'openplay'>('all');

  // Create Matrix Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [matrixTitle, setMatrixTitle] = useState('');
  const [matrixDate, setMatrixDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [matrixStartTime, setMatrixStartTime] = useState('06:00 PM');
  const [matrixEndTime, setMatrixEndTime] = useState('09:00 PM');
  const [maxPlayers, setMaxPlayers] = useState<number>(16);
  const [rotationRule, setRotationRule] = useState<'winners_stay' | 'all_4_rotate' | 'split_winners'>('winners_stay');
  const [isDupr, setIsDupr] = useState<boolean>(false);

  // Roster Builder States
  const [rosterTab, setRosterTab] = useState<'pull' | 'manual'>('pull');
  const [selectedSourceEventId, setSelectedSourceEventId] = useState<string>('');
  const [pulledCandidates, setPulledCandidates] = useState<OpenPlayMatchRosterItem[]>([]);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Set<string>>(new Set());

  // Manual Player Inputs
  const [manualPlayerName, setManualPlayerName] = useState('');
  const [manualPlayerDupr, setManualPlayerDupr] = useState('');
  const [manualPlayerRating, setManualPlayerRating] = useState('');
  const [manualPlayerSkill, setManualPlayerSkill] = useState<string>('Intermediate (3.0-3.5)');

  // Pending Roster for the new matrix
  const [pendingRoster, setPendingRoster] = useState<OpenPlayMatchRosterItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Local fallback matrix events (scoped to myCompany when specified)
  const [localMatrices, setLocalMatrices] = useState<OpenPlayEvent[]>(() => {
    try {
      const saved = localStorage.getItem('picklepoint_match_matrices');
      const list: OpenPlayEvent[] = saved ? JSON.parse(saved) : [];
      if (myCompany?.id) {
        return list.filter(
          (m) => m.companyId === myCompany.id || (!m.companyId && m.companyName?.toLowerCase() === myCompany.name?.toLowerCase())
        );
      }
      return list;
    } catch {
      return [];
    }
  });

  // Keep localMatrices synchronized when company filter changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem('picklepoint_match_matrices');
      const list: OpenPlayEvent[] = saved ? JSON.parse(saved) : [];
      if (myCompany?.id) {
        setLocalMatrices(
          list.filter(
            (m) => m.companyId === myCompany.id || (!m.companyId && m.companyName?.toLowerCase() === myCompany.name?.toLowerCase())
          )
        );
      } else {
        setLocalMatrices(list);
      }
    } catch {
      setLocalMatrices([]);
    }
  }, [myCompany?.id, myCompany?.name]);

  // Delete matrix confirmation modal states
  const [matrixToDelete, setMatrixToDelete] = useState<OpenPlayEvent | null>(null);
  const [isDeletingMatrix, setIsDeletingMatrix] = useState<boolean>(false);

  // Filter existing events that are match matrices or open play events
  const allMatrices = useMemo(() => {
    const fromDedicated = openPlayEvents.filter((ev) => ev.isMatchMatrix === true);
    const fromOpenPlay = openPlayEvents.filter((ev) => !ev.isMatchMatrix);
    const existingIds = new Set(openPlayEvents.map((e) => e.id));
    const uniqueLocal = localMatrices.filter((m) => !existingIds.has(m.id));

    let combined: OpenPlayEvent[] = [];
    if (sourceFilter === 'matrices') {
      combined = [...fromDedicated, ...uniqueLocal];
    } else if (sourceFilter === 'openplay') {
      combined = [...fromOpenPlay];
    } else {
      combined = [...fromDedicated, ...fromOpenPlay, ...uniqueLocal];
    }

    return combined.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [openPlayEvents, localMatrices, sourceFilter]);

  const filteredMatrices = useMemo(() => {
    return allMatrices.filter((m) => {
      const matchesSearch =
        m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.courtNames || []).some((cn) => cn.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allMatrices, searchQuery, statusFilter]);

  // Synchronize activeMatrix with sessionStorage and URL query parameter
  useEffect(() => {
    try {
      if (activeMatrix) {
        sessionStorage.setItem('picklepoint_active_matrix_id', activeMatrix.id);
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          let changed = false;
          if (url.searchParams.get('matrixId') !== activeMatrix.id) {
            url.searchParams.set('matrixId', activeMatrix.id);
            changed = true;
          }
          const foreignKeys = ['subtab', 'settingsSubTab', 'openplay_event', 'eventId', 'event', 'matrixEventId'];
          foreignKeys.forEach((key) => {
            if (url.searchParams.has(key)) {
              url.searchParams.delete(key);
              changed = true;
            }
          });
          if (changed) {
            window.history.replaceState(null, '', url.toString());
          }
        }
      } else {
        sessionStorage.removeItem('picklepoint_active_matrix_id');
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          let changed = false;
          if (url.searchParams.has('matrixId') || url.searchParams.has('matrix')) {
            url.searchParams.delete('matrixId');
            url.searchParams.delete('matrix');
            changed = true;
          }
          const foreignKeys = ['subtab', 'settingsSubTab', 'openplay_event', 'eventId', 'event', 'matrixEventId'];
          foreignKeys.forEach((key) => {
            if (url.searchParams.has(key)) {
              url.searchParams.delete(key);
              changed = true;
            }
          });
          if (changed) {
            window.history.replaceState(null, '', url.toString());
          }
        }
      }
    } catch (e) {}
  }, [activeMatrix]);

  // Auto-sync activeMatrix when allMatrices finishes loading from Firestore or local storage
  useEffect(() => {
    if (!activeMatrix && typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlMatrixId = params.get('matrixId') || params.get('matrix');
        const savedId = urlMatrixId || sessionStorage.getItem('picklepoint_active_matrix_id');
        if (savedId) {
          const found =
            allMatrices.find((m) => m.id === savedId) ||
            openPlayEvents.find((m) => m.id === savedId) ||
            localMatrices.find((m) => m.id === savedId);
          if (found) {
            setActiveMatrix(found);
            return;
          }

          // Direct Firestore fallback fetch if event is not yet loaded into state
          if (isFirebaseConfigured && db) {
            getDoc(doc(db, 'openplay_events', savedId))
              .then((snap) => {
                if (snap.exists()) {
                  const cloudEvent = normalizeOpenPlayEvent(snap.id, snap.data());
                  setActiveMatrix(cloudEvent);
                }
              })
              .catch((err) => {
                console.warn('Failed to restore active matrix from Firestore:', err);
              });
          }
        }
      } catch (e) {}
    }
  }, [allMatrices, activeMatrix, openPlayEvents, localMatrices]);

  // Handle source Open Play event selection for Roster Pullout
  useEffect(() => {
    if (!selectedSourceEventId) {
      setPulledCandidates([]);
      setSelectedCandidateIds(new Set());
      return;
    }

    // 1. Gather registrations from props or localStorage
    const eventRegs = openPlayRegistrations.filter((r) => r.eventId === selectedSourceEventId);
    let allCandidates: OpenPlayMatchRosterItem[] = [];

    if (eventRegs.length > 0) {
      eventRegs.forEach((r) => {
        if (r.status === 'cancelled') return;
        const mainPlayer: OpenPlayMatchRosterItem = {
          id: r.id || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: r.playerName || (r.user?.name) || 'Player',
          duprId: r.duprId || r.adminDuprId || (r.user?.duprId) || '',
          adminDuprId: r.adminDuprId || '',
          duprRating: r.duprRating || r.adminDuprRating || (r.user?.duprRating) || '',
          type: 'primary',
          status: 'active',
        };
        allCandidates.push(mainPlayer);

        if (Array.isArray(r.guests)) {
          r.guests.forEach((g: any, gIdx: number) => {
            allCandidates.push({
              id: `${r.id}_guest_${gIdx}`,
              name: g.name || `Guest of ${mainPlayer.name}`,
              duprId: g.duprId || '',
              duprRating: g.duprRating || '',
              type: 'guest',
              status: 'active',
            });
          });
        }
      });
    }

    // 2. Also check if local roster pool exists for this event
    try {
      const savedRosterStr = localStorage.getItem(`picklepoint_openplay_roster_${selectedSourceEventId}`);
      if (savedRosterStr) {
        const saved = JSON.parse(savedRosterStr) as OpenPlayMatchRosterItem[];
        const seenNames = new Set(allCandidates.map((c) => c.name.toLowerCase().trim()));
        saved.forEach((sp) => {
          if (!seenNames.has(sp.name.toLowerCase().trim())) {
            allCandidates.push(sp);
            seenNames.add(sp.name.toLowerCase().trim());
          }
        });
      }
    } catch (e) {
      console.warn('Error reading local roster:', e);
    }

    setPulledCandidates(allCandidates);
    setSelectedCandidateIds(new Set(allCandidates.map((c) => c.id)));
  }, [selectedSourceEventId, openPlayRegistrations]);

  // Tournament Event Import States & Candidate Extraction
  const [importSourceMode, setImportSourceMode] = useState<'openplay' | 'tournament'>('openplay');
  const [selectedSourceTournamentId, setSelectedSourceTournamentId] = useState<string>('');
  const [includePendingTournamentRegs, setIncludePendingTournamentRegs] = useState<boolean>(false);
  const [pendingLockedPartners, setPendingLockedPartners] = useState<Record<string, string>>({});
  const [pendingTeamScoringConfig, setPendingTeamScoringConfig] = useState<TeamScoringConfig | null>(null);
  const [duplicateSourceTitle, setDuplicateSourceTitle] = useState<string | null>(null);
  const [pendingDuplicatedMatches, setPendingDuplicatedMatches] = useState<OpenPlayMatch[]>([]);
  const [includeDuplicatedMatches, setIncludeDuplicatedMatches] = useState<boolean>(true);
  const [pendingCreatedRounds, setPendingCreatedRounds] = useState<number[]>([]);
  const [pendingRoundTitles, setPendingRoundTitles] = useState<Record<number, string>>({});

  const buildTournamentRosterAndLocks = (
    tEvent: TournamentEvent | undefined,
    includePending: boolean
  ): { candidates: OpenPlayMatchRosterItem[]; lockedMap: Record<string, string> } => {
    if (!tEvent) return { candidates: [], lockedMap: {} };
    const regs = tournamentRegistrations.filter(
      (r) =>
        r.tournamentId === tEvent.id &&
        r.status !== 'cancelled' &&
        (includePending || r.paymentStatus === 'paid')
    );

    const candidates: OpenPlayMatchRosterItem[] = [];
    const lockedMap: Record<string, string> = {};
    const isDoublesTournament = tEvent.matchFormat === 'doubles';

    regs.forEach((r) => {
      const pId = `t_${r.id}_p`;
      const gId = `t_${r.id}_g`;
      const hasPartner = isDoublesTournament && Boolean(r.partnerPlayer?.name);

      candidates.push({
        id: pId,
        name: r.primaryPlayer.name,
        duprId: r.primaryPlayer.duprId || '',
        type: 'primary',
        status: 'active',
        ...(hasPartner
          ? {
              lockedPartnerId: gId,
              lockedPartnerName: r.partnerPlayer!.name,
            }
          : {}),
      });

      if (hasPartner && r.partnerPlayer) {
        candidates.push({
          id: gId,
          name: r.partnerPlayer.name,
          duprId: r.partnerPlayer.duprId || '',
          type: 'guest',
          status: 'active',
          lockedPartnerId: pId,
          lockedPartnerName: r.primaryPlayer.name,
        });
        lockedMap[pId] = gId;
        lockedMap[gId] = pId;
      }
    });

    return { candidates, lockedMap };
  };

  const selectedSourceTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedSourceTournamentId),
    [tournaments, selectedSourceTournamentId]
  );

  const { candidates: pulledTournamentCandidates, lockedMap: pulledTournamentLockedMap } = useMemo(
    () => buildTournamentRosterAndLocks(selectedSourceTournament, includePendingTournamentRegs),
    [selectedSourceTournament, tournamentRegistrations, includePendingTournamentRegs]
  );

  const handleImportTournamentRoster = () => {
    if (!selectedSourceTournament || pulledTournamentCandidates.length === 0) return;
    const existingNames = new Set(pendingRoster.map((p) => p.name.toLowerCase().trim()));
    const unique = pulledTournamentCandidates.filter((p) => !existingNames.has(p.name.toLowerCase().trim()));
    const availableSlots = Math.max(0, maxPlayers - pendingRoster.length);
    if (availableSlots <= 0) {
      setErrorMessage(`Maximum capacity of ${maxPlayers} players already reached.`);
      return;
    }
    const capped = unique.slice(0, availableSlots);
    const cappedIds = new Set(capped.map((c) => c.id));
    const nextLocks: Record<string, string> = { ...pendingLockedPartners };
    Object.entries(pulledTournamentLockedMap).forEach(([k, v]) => {
      if (cappedIds.has(k) && cappedIds.has(v)) {
        nextLocks[k] = v;
      }
    });
    setPendingLockedPartners(nextLocks);
    setPendingRoster((prev) => [...prev, ...capped]);
    if (unique.length > availableSlots) {
      setErrorMessage(`Only imported ${availableSlots} player(s) to adhere to the ${maxPlayers} max capacity limit.`);
    } else {
      setErrorMessage(null);
    }
  };

  // Auto-open Create Modal when navigated from Tournament Details "Create Match Matrix"
  useEffect(() => {
    if (!preselectedTournamentId) return;
    const t = tournaments.find((x) => x.id === preselectedTournamentId);
    if (!t) return;

    const { candidates, lockedMap } = buildTournamentRosterAndLocks(t, false);
    const formatTime = (timeStr?: string) => {
      if (!timeStr) return '06:00 PM';
      if (/am|pm/i.test(timeStr)) return timeStr;
      const [hStr, mStr] = timeStr.split(':');
      const h = parseInt(hStr, 10);
      if (Number.isNaN(h)) return timeStr;
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${ampm}`;
    };

    setMatrixTitle(`${t.name} - Match Matrix`);
    setMatrixDate(t.eventDate || new Date().toISOString().split('T')[0]);
    setMatrixStartTime(formatTime(t.startTime));
    setMatrixEndTime(formatTime(t.endTime));
    setMaxPlayers(Math.max(t.maxPlayers || 16, candidates.length || 4));
    setRotationRule('winners_stay');
    setIsDupr(Boolean(t.isDupr));
    setRosterTab('pull');
    setImportSourceMode('tournament');
    setSelectedSourceTournamentId(t.id);
    setIncludePendingTournamentRegs(false);
    setPendingRoster(candidates);
    setPendingLockedPartners(lockedMap);
    setErrorMessage(null);
    setIsCreateModalOpen(true);
    onClearPreselectedTournament?.();
  }, [preselectedTournamentId, tournaments]);

  // Compute headcount / players available in an Open Play event
  const getEventPlayerCount = (ev: OpenPlayEvent): number => {
    const eventRegs = openPlayRegistrations.filter((r) => r.eventId === ev.id && r.status !== 'cancelled');
    let count = eventRegs.reduce(
      (sum, r) => sum + (r.playerCount || 1 + (Array.isArray(r.guests) ? r.guests.length : 0)),
      0
    );

    try {
      const savedRosterStr = localStorage.getItem(`picklepoint_openplay_roster_${ev.id}`);
      if (savedRosterStr) {
        const saved = JSON.parse(savedRosterStr);
        if (Array.isArray(saved) && saved.length > count) {
          count = saved.length;
        }
      }
    } catch {}

    return count;
  };

  // Open Create Modal & reset states
  const handleOpenCreateModal = () => {
    if (isSuperAdmin) {
      alert("Super Administrators have read-only view access to Match Matrices and cannot create sessions.");
      return;
    }
    setMatrixTitle('');
    setMatrixDate(new Date().toISOString().split('T')[0]);
    setMatrixStartTime('06:00 PM');
    setMatrixEndTime('09:00 PM');
    setMaxPlayers(16);
    setRotationRule('winners_stay');
    setIsDupr(false);
    setSelectedSourceEventId('');
    setImportSourceMode('openplay');
    setSelectedSourceTournamentId('');
    setIncludePendingTournamentRegs(false);
    setPendingLockedPartners({});
    setPendingTeamScoringConfig(null);
    setDuplicateSourceTitle(null);
    setPendingDuplicatedMatches([]);
    setIncludeDuplicatedMatches(true);
    setPendingCreatedRounds([]);
    setPendingRoundTitles({});
    setPulledCandidates([]);
    setSelectedCandidateIds(new Set());
    setPendingRoster([]);
    setErrorMessage(null);
    setIsCreateModalOpen(true);
  };

  // Duplicate an existing Match Matrix or Open Play session into a pre-filled Create modal
  const handleDuplicateMatrix = async (matrix: OpenPlayEvent) => {
    if (isSuperAdmin) {
      alert("Super Administrators have read-only view access to Match Matrices and cannot duplicate sessions.");
      return;
    }

    setMatrixTitle(`${matrix.title} (Copy)`);
    setMatrixDate(matrix.eventDate || new Date().toISOString().split('T')[0]);
    setMatrixStartTime(matrix.startTime || '06:00 PM');
    setMatrixEndTime(matrix.endTime || '09:00 PM');
    setMaxPlayers(matrix.maxParticipants || 16);
    setRotationRule(matrix.rotationRule || 'winners_stay');
    setIsDupr(Boolean(matrix.isDupr));
    setSelectedSourceEventId('');
    setImportSourceMode('openplay');
    setSelectedSourceTournamentId('');
    setIncludePendingTournamentRegs(false);
    setPulledCandidates([]);
    setSelectedCandidateIds(new Set());
    setErrorMessage(null);

    // 1. Resolve Roster Pool (prefer localStorage edits -> event.rosterPool -> confirmed Open Play registrations)
    let copiedRoster: OpenPlayMatchRosterItem[] = [];
    try {
      const savedRosterStr = localStorage.getItem(`picklepoint_openplay_roster_${matrix.id}`);
      if (savedRosterStr) {
        const parsed = JSON.parse(savedRosterStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          copiedRoster = parsed;
        }
      }
    } catch {}

    if (copiedRoster.length === 0 && Array.isArray(matrix.rosterPool) && matrix.rosterPool.length > 0) {
      copiedRoster = matrix.rosterPool;
    }

    if (copiedRoster.length === 0) {
      const eventRegs = openPlayRegistrations.filter(
        (r) => r.eventId === matrix.id && r.status !== 'cancelled'
      );
      eventRegs.forEach((r) => {
        copiedRoster.push({
          id: r.id || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: r.userName || r.userEmail || 'Player',
          duprId: r.duprId || '',
          duprRating: r.duprRating || '',
          skillLevel: r.skillLevel || 'Intermediate',
          type: 'primary',
          status: 'active',
          email: r.userEmail,
          phone: r.userPhone,
        });
        if (Array.isArray(r.guests)) {
          r.guests.forEach((g: any, gIdx: number) => {
            if (!g?.name) return;
            copiedRoster.push({
              id: `${r.id || 'reg'}_g${gIdx}_${Math.random().toString(36).substring(2, 5)}`,
              name: g.name,
              duprId: g.duprId || '',
              duprRating: '',
              skillLevel: g.skillLevel || r.skillLevel || 'Intermediate',
              type: 'guest',
              status: 'active',
            });
          });
        }
      });
    }

    // Reset player status to active for the fresh duplicated board
    const normalizedRoster = copiedRoster.map((item) => ({
      ...item,
      status: 'active' as const,
    }));
    setPendingRoster(normalizedRoster);
    if (normalizedRoster.length > (matrix.maxParticipants || 16)) {
      setMaxPlayers(normalizedRoster.length);
    }

    // 2. Resolve Locked Partners
    let copiedLocks: Record<string, string> = {};
    try {
      const savedLocksStr = localStorage.getItem(`picklepoint_openplay_locked_partners_${matrix.id}`);
      if (savedLocksStr) {
        const parsed = JSON.parse(savedLocksStr);
        if (parsed && typeof parsed === 'object') {
          copiedLocks = parsed;
        }
      }
    } catch {}
    if (Object.keys(copiedLocks).length === 0 && (matrix as any).lockedPartners) {
      copiedLocks = { ...(matrix as any).lockedPartners };
    }
    setPendingLockedPartners(copiedLocks);

    // 3. Resolve Team Scoring Config
    let copiedScoring: TeamScoringConfig | null = null;
    try {
      const savedScoringStr = localStorage.getItem(`picklepoint_team_scoring_${matrix.id}`);
      if (savedScoringStr) {
        copiedScoring = JSON.parse(savedScoringStr);
      }
    } catch {}
    if (!copiedScoring && (matrix as any).teamScoringConfig) {
      copiedScoring = { ...(matrix as any).teamScoringConfig };
    }
    setPendingTeamScoringConfig(copiedScoring);

    // 4. Resolve Rounds & Games (Matches) from localStorage or Firestore
    let sourceMatches: OpenPlayMatch[] = [];
    try {
      const savedMatchesStr = localStorage.getItem(`picklepoint_openplay_matches_${matrix.id}`);
      if (savedMatchesStr) {
        const parsed = JSON.parse(savedMatchesStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          sourceMatches = parsed;
        }
      }
    } catch {}

    if (sourceMatches.length === 0 && isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(query(collection(db, 'openplay_matches'), where('eventId', '==', matrix.id)));
        sourceMatches = snap.docs.map((d) => ({ ...(d.data() as OpenPlayMatch), id: d.id }));
      } catch (err) {
        console.warn('Failed to fetch source matches for duplication:', err);
      }
    }

    const sortedMatches = [...sourceMatches].sort((a, b) => (a.round || 1) - (b.round || 1));
    setPendingDuplicatedMatches(sortedMatches);

    // 5. Resolve Created Rounds (including empty rounds) & Custom Round Titles
    const roundSet = new Set<number>(sortedMatches.map((m) => m.round || 1));
    try {
      const savedRoundsStr = localStorage.getItem(`picklepoint_created_rounds_${matrix.id}`);
      if (savedRoundsStr) {
        const parsedRounds = JSON.parse(savedRoundsStr);
        if (Array.isArray(parsedRounds)) {
          parsedRounds.forEach((r) => {
            if (typeof r === 'number' && r > 0) roundSet.add(r);
          });
        }
      }
    } catch {}
    const mergedRounds = Array.from(roundSet).sort((a, b) => a - b);
    setPendingCreatedRounds(mergedRounds);

    let copiedTitles: Record<number, string> = {};
    try {
      const savedTitlesStr =
        localStorage.getItem(`picklepoint_openplay_round_titles_${matrix.id}`) ||
        localStorage.getItem(`picklepoint_round_titles_${matrix.id}`);
      if (savedTitlesStr) {
        const parsedTitles = JSON.parse(savedTitlesStr);
        if (parsedTitles && typeof parsedTitles === 'object') {
          copiedTitles = parsedTitles;
        }
      }
    } catch {}
    setPendingRoundTitles(copiedTitles);

    setIncludeDuplicatedMatches(sortedMatches.length > 0 || mergedRounds.length > 0);

    setDuplicateSourceTitle(matrix.title);
    setIsCreateModalOpen(true);
  };

  const isPendingCapacityFull = pendingRoster.length >= maxPlayers;

  // Add manual player to pending roster
  const handleAddManualPlayer = () => {
    if (!manualPlayerName.trim()) return;
    if (pendingRoster.length >= maxPlayers) {
      setErrorMessage(`Maximum capacity of ${maxPlayers} players reached. Cannot add more players.`);
      return;
    }
    const newPlayer: OpenPlayMatchRosterItem = {
      id: `manual_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: manualPlayerName.trim(),
      duprId: manualPlayerDupr.trim().toUpperCase(),
      duprRating: manualPlayerRating.trim(),
      skillLevel: manualPlayerSkill,
      type: 'primary',
      status: 'active',
    };
    setPendingRoster((prev) => [...prev, newPlayer]);
    setManualPlayerName('');
    setManualPlayerDupr('');
    setManualPlayerRating('');
    setErrorMessage(null);
  };

  // Import pulled candidates into pending roster
  const handleImportPulledRoster = () => {
    const toImport = pulledCandidates.filter((c) => selectedCandidateIds.has(c.id));
    const existingNames = new Set(pendingRoster.map((p) => p.name.toLowerCase().trim()));
    const unique = toImport.filter((p) => !existingNames.has(p.name.toLowerCase().trim()));

    const availableSlots = Math.max(0, maxPlayers - pendingRoster.length);
    if (availableSlots <= 0) {
      setErrorMessage(`Maximum capacity of ${maxPlayers} players already reached.`);
      return;
    }

    const capped = unique.slice(0, availableSlots);
    if (unique.length > availableSlots) {
      setErrorMessage(`Only imported ${availableSlots} player(s) to adhere to the ${maxPlayers} max capacity limit.`);
    } else {
      setErrorMessage(null);
    }
    setPendingRoster((prev) => [...prev, ...capped]);
  };

  // Quick Seed Mock Players for development / staging testing
  const handleQuickSeed = () => {
    const mockNames = [
      'Marcus Rivera', 'Althea Cruz', 'Joshua Reyes', 'Bianca Santos',
      'Rafael Mendoza', 'Kyla Dizon', 'Gabriel Tan', 'Chloe Ramos',
      'Ethan Garcia', 'Jasmine Lopez', 'Christian Bautista', 'Nicole Lim'
    ];
    const targetCount = Math.min(mockNames.length, maxPlayers);
    const seeded: OpenPlayMatchRosterItem[] = mockNames.slice(0, targetCount).map((name, idx) => ({
      id: `mock_${Date.now()}_${idx}`,
      name,
      duprId: `PKL${Math.floor(1000 + Math.random() * 9000)}`,
      duprRating: (3.0 + Math.random() * 1.5).toFixed(2),
      type: 'primary',
      status: 'active',
    }));
    setPendingRoster(seeded);
    setErrorMessage(null);
  };

  // Remove player from pending roster
  const handleRemoveFromRoster = (id: string) => {
    setPendingRoster((prev) => prev.filter((p) => p.id !== id));
  };

  // Submit and create new Match Matrix
  const handleCreateMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuperAdmin) {
      alert("Super Administrators have read-only view access to Match Matrices and cannot create sessions.");
      return;
    }
    if (!matrixTitle.trim()) {
      setErrorMessage('Please enter a Match Matrix title.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const matrixId = `matrix_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const courtNames = courts.length > 0 ? courts.map((c) => c.name) : ['Court 1'];
    const courtIds = courts.map((c) => c.id);

    // Auto-commit manual player if text is still in input and under maxPlayers
    const finalRoster = [...pendingRoster];
    if (manualPlayerName.trim() && finalRoster.length < maxPlayers) {
      const manualPlayer: OpenPlayMatchRosterItem = {
        id: `manual_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: manualPlayerName.trim(),
        duprId: manualPlayerDupr.trim().toUpperCase(),
        duprRating: manualPlayerRating.trim(),
        skillLevel: manualPlayerSkill,
        type: 'primary',
        status: 'active',
      };
      finalRoster.push(manualPlayer);
    }

    const newMatrixEvent: OpenPlayEvent = {
      id: matrixId,
      companyId: myCompany?.id || undefined,
      companyName: myCompany?.name || undefined,
      title: matrixTitle.trim(),
      eventDate: matrixDate,
      startTime: matrixStartTime,
      endTime: matrixEndTime,
      location: courts[0]?.location || myCompany?.address || 'PicklePoint Arena',
      category: 'Open to All',
      skillLevel: isDupr ? 'DUPR Rated Match Matrix' : 'All Skill Levels',
      description: `Match Matrix Board created on ${matrixDate}.`,
      maxParticipants: maxPlayers,
      registrationFee: 0,
      createdByUid: 'admin',
      createdByEmail: currentAdminEmail,
      createdAt: new Date().toISOString(),
      status: 'active',
      rotationRule: rotationRule || 'winners_stay',
      courtIds: courtIds,
      courtNames: courtNames,
      isDupr: isDupr,
      isMatchMatrix: true,
      rosterPool: finalRoster,
      ...(Object.keys(pendingLockedPartners).length > 0 ? { lockedPartners: pendingLockedPartners } : {}),
      ...(pendingTeamScoringConfig ? { teamScoringConfig: pendingTeamScoringConfig } : {}),
    };

    try {
      // 1. Save event to Firestore
      if (isFirebaseConfigured && db) {
        try {
          const cleanEvent = JSON.parse(
            JSON.stringify(newMatrixEvent, (_, v) => (v === undefined ? null : v))
          );
          await setDoc(doc(db, 'openplay_events', matrixId), cleanEvent);
        } catch (cloudErr) {
          console.warn('Firestore write warning:', cloudErr);
        }
      }

      // 2. Save roster pool & locked partners to localStorage for OpenPlayMatchManagement
      if (finalRoster.length > 0) {
        localStorage.setItem(`picklepoint_openplay_roster_${matrixId}`, JSON.stringify(finalRoster));
      }
      if (Object.keys(pendingLockedPartners).length > 0) {
        localStorage.setItem(`picklepoint_openplay_locked_partners_${matrixId}`, JSON.stringify(pendingLockedPartners));
      }
      if (pendingTeamScoringConfig) {
        localStorage.setItem(`picklepoint_team_scoring_${matrixId}`, JSON.stringify(pendingTeamScoringConfig));
      }

      // 2b. Clone rounds & games (matches) with scores/statuses reset if duplicating
      if (includeDuplicatedMatches && (pendingDuplicatedMatches.length > 0 || pendingCreatedRounds.length > 0)) {
        if (pendingCreatedRounds.length > 0) {
          try {
            localStorage.setItem(`picklepoint_created_rounds_${matrixId}`, JSON.stringify(pendingCreatedRounds));
          } catch {}
        }
        if (Object.keys(pendingRoundTitles).length > 0) {
          try {
            localStorage.setItem(`picklepoint_openplay_round_titles_${matrixId}`, JSON.stringify(pendingRoundTitles));
            localStorage.setItem(`picklepoint_round_titles_${matrixId}`, JSON.stringify(pendingRoundTitles));
          } catch {}
        }
      }

      if (includeDuplicatedMatches && pendingDuplicatedMatches.length > 0) {
        const baseTs = Date.now();
        const nowIso = new Date().toISOString();
        const clonedMatches: OpenPlayMatch[] = pendingDuplicatedMatches.map((m, idx) => {
          const { winner: _w, ...rest } = m as OpenPlayMatch & { winner?: unknown };
          return {
            ...rest,
            id: `op-match-${matrixId}-r${m.round}-g${idx + 1}-${baseTs}`,
            eventId: matrixId,
            status: 'scheduled',
            teamRed: {
              players: (m.teamRed?.players || []).map((p) => ({ ...p })),
              score: 0,
            },
            teamBlue: {
              players: (m.teamBlue?.players || []).map((p) => ({ ...p })),
              score: 0,
            },
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        });

        try {
          localStorage.setItem(`picklepoint_openplay_matches_${matrixId}`, JSON.stringify(clonedMatches));
        } catch (e) {
          console.warn('Failed to save duplicated matches to localStorage:', e);
        }

        if (isFirebaseConfigured && db) {
          try {
            await Promise.all(
              clonedMatches.map((cm) => {
                const cleanedMatch = JSON.parse(
                  JSON.stringify(cm, (_, v) => (v === undefined ? null : v))
                );
                return setDoc(doc(db!, 'openplay_matches', cm.id), cleanedMatch);
              })
            );
          } catch (cloudMatchErr) {
            console.warn('Firestore duplicated matches write warning:', cloudMatchErr);
          }
        }
      }

      // 3. Save to localMatrices
      const updatedMatrices = [newMatrixEvent, ...localMatrices];
      setLocalMatrices(updatedMatrices);
      localStorage.setItem('picklepoint_match_matrices', JSON.stringify(updatedMatrices));

      if (onRefreshEvents) onRefreshEvents();

      setManualPlayerName('');
      setManualPlayerDupr('');
      setManualPlayerRating('');
      setPendingTeamScoringConfig(null);
      setDuplicateSourceTitle(null);
      setPendingDuplicatedMatches([]);
      setIncludeDuplicatedMatches(true);
      setPendingCreatedRounds([]);
      setPendingRoundTitles({});
      setIsCreateModalOpen(false);
      // Immediately launch the created matrix!
      setActiveMatrix(newMatrixEvent);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create match matrix.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Match Matrix Confirmation Handler
  const handleConfirmDeleteMatrix = async () => {
    if (isSuperAdmin) {
      alert("Super Administrators have read-only view access to Match Matrices and cannot delete sessions.");
      return;
    }
    if (!matrixToDelete) return;
    const matrixId = matrixToDelete.id;
    setIsDeletingMatrix(true);

    try {
      if (isFirebaseConfigured && db) {
        await deleteDoc(doc(db, 'openplay_events', matrixId)).catch(() => {});
        // Also cleanup matches for this matrix
        try {
          const snap = await getDocs(query(collection(db, 'openplay_matches'), where('eventId', '==', matrixId)));
          snap.forEach((d) => deleteDoc(d.ref));
        } catch {}
      }

      localStorage.removeItem(`picklepoint_openplay_roster_${matrixId}`);
      localStorage.removeItem(`picklepoint_openplay_matches_${matrixId}`);

      const updated = localMatrices.filter((m) => m.id !== matrixId);
      setLocalMatrices(updated);
      localStorage.setItem('picklepoint_match_matrices', JSON.stringify(updated));

      if (activeMatrix?.id === matrixId) setActiveMatrix(null);
      if (onRefreshEvents) onRefreshEvents();
      setMatrixToDelete(null);
    } catch (err) {
      console.error('Failed to delete match matrix:', err);
    } finally {
      setIsDeletingMatrix(false);
    }
  };

  // If a matrix is active, render the comprehensive match engine!
  if (activeMatrix) {
    return (
      <div className="space-y-4 animate-fade-in text-left">
        {/* Live Match Engine */}
        <AdminOpenPlayMatchManagement
          event={activeMatrix}
          registrations={openPlayRegistrations}
          backLabel="Back to Match Matrices"
          onBack={() => setActiveMatrix(null)}
          isSuperAdmin={isSuperAdmin}
        />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-5 sm:space-y-6 animate-fade-in text-left">
      {/* QUICK STATS CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="p-3 sm:p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-brand-lime" /> Total Boards
          </div>
          <div className="text-xl sm:text-2xl font-black text-white mt-1">{allMatrices.length}</div>
        </div>

        <div className="p-3 sm:p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Play className="w-3.5 h-3.5 text-purple-400" /> Active Boards
          </div>
          <div className="text-xl sm:text-2xl font-black text-purple-300 mt-1">
            {allMatrices.filter((m) => m.status === 'active').length}
          </div>
        </div>

        <div className="p-3 sm:p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" /> Venue Courts
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-300 mt-1">{courts.length}</div>
        </div>

        <div className="p-3 sm:p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-cyan-400" /> Open Play Sessions
          </div>
          <div className="text-xl sm:text-2xl font-black text-cyan-300 mt-1">
            {openPlayEvents.filter((e) => !e.isMatchMatrix).length}
          </div>
        </div>
      </div>

      {/* FILTER, SEARCH & CREATE ACTION BAR */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/40 p-3 rounded-2xl border border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title or court..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
            />
          </div>

          {/* Source Type Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                sourceFilter === 'all' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Sessions
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('matrices')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                sourceFilter === 'matrices' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Tournament Matrices
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('openplay')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                sourceFilter === 'openplay' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Open Play
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-2.5 w-full lg:w-auto">
          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto overflow-x-auto pb-0.5 sm:pb-0">
            {(['all', 'active', 'draft', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer shrink-0 ${
                  statusFilter === st
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {!isSuperAdmin && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-lime hover:bg-lime-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-brand-lime/20 cursor-pointer hover:scale-[1.02] shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Create Match Matrix</span>
            </button>
          )}
        </div>
      </div>

      {/* MATRIX CARDS GRID */}
      {filteredMatrices.length === 0 ? (
        <div className="p-12 text-center rounded-3xl bg-slate-900/40 border border-slate-800/80 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center mx-auto">
            <Grid3X3 className="w-7 h-7 text-brand-lime" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-white">No Match Matrices Found</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Create your first Match Matrix to organize players, run automated tournament pairings, or pull rosters from Open Play sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer transition-all shadow-lg shadow-purple-600/30"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Create Match Matrix Now</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredMatrices.map((matrix) => {
            const matchedCompany = companies.find(
              (c: any) => c.id === matrix.companyId || (matrix.companyName && c.name?.trim().toLowerCase() === matrix.companyName.trim().toLowerCase())
            );
            const companyName = matrix.companyName || matchedCompany?.name || 'Pickleball Facility';
            const companyLogo = matrix.companyLogoUrl || matchedCompany?.logoUrl;

            return (
              <div
                key={matrix.id}
                onClick={() => setActiveMatrix(matrix)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveMatrix(matrix);
                  }
                }}
                role="button"
                tabIndex={0}
                className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 hover:border-purple-500/60 hover:bg-slate-900 hover:shadow-2xl hover:shadow-purple-500/10 transition-all space-y-4 shadow-xl flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-3">
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                        matrix.isMatchMatrix
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}>
                        {matrix.isMatchMatrix ? 'Tournament Matrix' : 'Open Play Session'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-extrabold uppercase tracking-wide">
                        {matrix.rotationRule === 'winners_stay' ? 'Winners Stay' : matrix.rotationRule === 'all_4_rotate' ? 'Round Robin' : 'Random Doubles'}
                      </span>
                    </div>

                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                      matrix.status === 'active'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : matrix.status === 'completed'
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}>
                      {matrix.status}
                    </span>
                  </div>

                  {/* Facility Branding Pill */}
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800/80 mb-2.5 shadow-inner">
                    {companyLogo ? (
                      <img
                        src={companyLogo}
                        alt={companyName}
                        className="w-4 h-4 rounded-md object-cover border border-purple-500/40 flex-shrink-0 shadow-sm"
                        onError={(e) => { (e.currentTarget as HTMLElement).style.display = 'none'; }}
                      />
                    ) : (
                      <div className="w-4 h-4 rounded-md bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 flex-shrink-0">
                        <Building2 className="w-2.5 h-2.5" />
                      </div>
                    )}
                    <span className="text-[11px] font-bold text-slate-300 truncate">{companyName}</span>
                  </div>

                  {/* Title & Info */}
                  <div>
                    <h3 className="font-black text-white text-base group-hover:text-brand-lime transition-colors">
                      {matrix.title}
                    </h3>
                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-purple-400" /> {matrix.eventDate}
                      </span>
                      <span className="flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5 text-purple-400" /> {matrix.startTime}
                      </span>
                    </div>
                  </div>

                  {/* Assigned Courts */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Assigned Courts ({matrix.courtNames?.length || 1})
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(matrix.courtNames && matrix.courtNames.length > 0 ? matrix.courtNames : ['Court 1']).map((cn, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-bold text-slate-300"
                        >
                          {cn}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Player Capacity Badge */}
                  <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/80">
                    <span className="flex items-center gap-1 font-medium">
                      <Users className="w-3.5 h-3.5 text-brand-lime" /> Max Capacity
                    </span>
                    <strong className="text-white font-bold">{matrix.maxParticipants} Players</strong>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
                  {!isSuperAdmin && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMatrixToDelete(matrix);
                        }}
                        title="Delete Matrix"
                        aria-label="Delete Matrix"
                        className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateMatrix(matrix);
                        }}
                        title="Duplicate Match Matrix"
                        aria-label="Duplicate Match Matrix"
                        className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-purple-500/20 text-slate-400 hover:text-purple-300 transition-all cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMatrix(matrix);
                    }}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-purple-600/25 transition-all cursor-pointer hover:scale-[1.02]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isSuperAdmin ? 'View Matrix' : 'Open Matrix'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* MODAL: CREATE MATCH MATRIX */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in text-left">
          <form
            onSubmit={handleCreateMatrix}
            className="bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl max-h-[90dvh] sm:max-h-[90vh] flex flex-col min-w-0"
          >
            {/* Sticky Header */}
            <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/90 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shrink-0">
                  <Grid3X3 className="w-5 h-5 text-brand-lime" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-white text-sm sm:text-base truncate">
                    {duplicateSourceTitle ? 'Duplicate Match Matrix' : 'Create New Match Matrix'}
                  </h3>
                  <p className="text-slate-400 text-[11px] sm:text-xs font-medium line-clamp-2 sm:line-clamp-none">
                    {duplicateSourceTitle
                      ? `Copied settings, roster & locked teams from "${duplicateSourceTitle}" (matches & scores reset).`
                      : 'Configure tournament courts, player limits, and pull rosters from Open Play sessions.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
                  {errorMessage}
                </div>
              )}

              {duplicateSourceTitle && (pendingDuplicatedMatches.length > 0 || pendingCreatedRounds.length > 0) && (
                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 cursor-pointer hover:bg-purple-500/15 transition-colors">
                  <input
                    type="checkbox"
                    checked={includeDuplicatedMatches}
                    onChange={(e) => setIncludeDuplicatedMatches(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-brand-lime cursor-pointer shrink-0"
                  />
                  <div className="space-y-0.5 text-xs">
                    <div className="font-bold text-white">
                      Copy {pendingCreatedRounds.length || new Set(pendingDuplicatedMatches.map((m) => m.round)).size} Round(s) &amp; {pendingDuplicatedMatches.length} Game(s)
                    </div>
                    <p className="text-slate-300 text-[11px]">
                      Includes all round-robin/scheduled matchups and court assignments with scores reset to 0 and status set to scheduled.
                    </p>
                  </div>
                </label>
              )}

              {/* SECTION 1: BASIC MATRIX CONFIGURATION */}
              <div className="p-3.5 sm:p-4.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3.5 sm:space-y-4 min-w-0 w-full max-w-full overflow-hidden">
                <div className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5 pb-2 border-b border-slate-800/80">
                  <Sparkles className="w-4 h-4 text-brand-lime shrink-0" /> 1. Matrix Configuration
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4 min-w-0">
                  <div className="space-y-1.5 lg:col-span-3 min-w-0">
                    <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Match Matrix Title <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={matrixTitle}
                      onChange={(e) => setMatrixTitle(e.target.value)}
                      placeholder="e.g. Friday Night Doubles Matrix"
                      className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0 w-full max-w-full overflow-hidden box-border">
                    <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Event Date <span className="text-rose-400">*</span>
                    </label>
                    <div className="w-full min-w-0 max-w-full overflow-hidden box-border bg-slate-900 border border-slate-700 focus-within:border-purple-400 rounded-xl px-3.5 sm:px-4 py-2.5 flex items-center">
                      <input
                        type="date"
                        required
                        value={matrixDate}
                        onChange={(e) => setMatrixDate(e.target.value)}
                        className="w-full min-w-0 max-w-full flex-1 bg-transparent border-0 p-0 text-xs text-white focus:outline-none font-medium appearance-none block"
                        style={{ colorScheme: 'dark', WebkitAppearance: 'none' }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Max Players Capacity <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={64}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(parseInt(e.target.value, 10) || 16)}
                      className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-400 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      DUPR Rated Session?
                    </label>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setIsDupr(false)}
                        className={`flex-1 py-2.5 sm:py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                          !isDupr
                            ? 'bg-slate-800 text-white border-slate-600'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        Non-DUPR
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDupr(true)}
                        className={`flex-1 py-2.5 sm:py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                          isDupr
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        DUPR Rated
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: ROSTER POOL BUILDER */}
              <div className="p-3.5 sm:p-4.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3.5 sm:space-y-4 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-slate-800/80 gap-2">
                  <div className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand-lime shrink-0" /> 2. Roster Pool Management
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-md border ${
                        isPendingCapacityFull
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          : 'bg-purple-500/20 text-white border-purple-500/40'
                      }`}
                    >
                      {pendingRoster.length} / {maxPlayers} Players {isPendingCapacityFull ? '(FULL)' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={handleQuickSeed}
                      disabled={isPendingCapacityFull}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-brand-lime font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Zap className="w-3 h-3 text-brand-lime" /> Quick Seed {Math.min(12, maxPlayers)}
                    </button>
                  </div>
                </div>

                {/* Roster Source Tabs */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRosterTab('pull')}
                    className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center truncate ${
                      rosterTab === 'pull'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pull from Open Play
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterTab('manual')}
                    className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center truncate ${
                      rosterTab === 'manual'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Insert Manually
                  </button>
                </div>

                {/* TAB 1: PULL FROM OPEN PLAY OR TOURNAMENT */}
                {rosterTab === 'pull' && (
                  <div className="space-y-3 animate-fade-in min-w-0">
                    {/* Source Switcher: Open Play vs Tournament */}
                    <div className="flex items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl w-fit">
                      <button
                        type="button"
                        onClick={() => setImportSourceMode('openplay')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          importSourceMode === 'openplay'
                            ? 'bg-purple-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Open Play Event
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportSourceMode('tournament')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          importSourceMode === 'tournament'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Tournament Event
                      </button>
                    </div>

                    {importSourceMode === 'openplay' ? (
                      <>
                        <div className="space-y-1.5 min-w-0">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                            Select Existing or Completed Open Play Event
                          </label>
                          <select
                            value={selectedSourceEventId}
                            onChange={(e) => setSelectedSourceEventId(e.target.value)}
                            className="w-full min-w-0 max-w-full truncate bg-slate-900 border border-slate-700 rounded-xl px-3 sm:px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-400 cursor-pointer font-medium"
                          >
                            <option value="">-- Choose an Open Play Session --</option>
                            {openPlayEvents.filter((ev) => !ev.isMatchMatrix).map((ev) => {
                              const playerCount = getEventPlayerCount(ev);
                              const playerStr = `${playerCount} ${playerCount === 1 ? 'player' : 'players'}${
                                ev.maxParticipants ? ` / ${ev.maxParticipants} max` : ''
                              }`;
                              return (
                                <option key={ev.id} value={ev.id}>
                                  {ev.title} ({ev.eventDate}) [{ev.status.toUpperCase()}] • {playerStr}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {pulledCandidates.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
                              <span className="font-bold text-white">Found {pulledCandidates.length} Attendees</span>
                              <button
                                type="button"
                                onClick={handleImportPulledRoster}
                                disabled={isPendingCapacityFull}
                                className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-lg bg-brand-lime text-slate-950 font-black text-xs uppercase tracking-wider hover:bg-lime-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-center"
                              >
                                {isPendingCapacityFull ? 'Capacity Full' : `+ Import to Matrix (${pulledCandidates.length})`}
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                              {pulledCandidates.map((c) => (
                                <div
                                  key={c.id}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between gap-1.5 min-w-0"
                                >
                                  <span className="truncate">{c.name}</span>
                                  {c.duprId && <span className="text-[9px] text-brand-lime font-bold shrink-0">{c.duprId}</span>}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="space-y-1.5 min-w-0">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                            Select Tournament Event
                          </label>
                          <select
                            value={selectedSourceTournamentId}
                            onChange={(e) => setSelectedSourceTournamentId(e.target.value)}
                            className="w-full min-w-0 max-w-full truncate bg-slate-900 border border-slate-700 rounded-xl px-3 sm:px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer font-medium"
                          >
                            <option value="">-- Choose a Tournament Event --</option>
                            {tournaments.map((t) => {
                              const confirmedCount = tournamentRegistrations
                                .filter((r) => r.tournamentId === t.id && r.status !== 'cancelled' && r.paymentStatus === 'paid')
                                .reduce((s, r) => s + (r.totalPlayers || 1), 0);
                              return (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.eventDate}) [{t.matchFormat === 'doubles' ? 'DOUBLES' : 'SINGLES'}] • {confirmedCount} confirmed
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {selectedSourceTournament && (
                          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includePendingTournamentRegs}
                              onChange={(e) => setIncludePendingTournamentRegs(e.target.checked)}
                              className="rounded border-slate-700 bg-slate-900 text-amber-400 focus:ring-0"
                            />
                            <span>Include Pending payment entries</span>
                          </label>
                        )}

                        {pulledTournamentCandidates.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white">
                                  Found {pulledTournamentCandidates.length} Players
                                </span>
                                {selectedSourceTournament?.matchFormat === 'doubles' && (
                                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold">
                                    Doubles Teams Locked
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={handleImportTournamentRoster}
                                disabled={isPendingCapacityFull}
                                className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-lg bg-brand-lime text-slate-950 font-black text-xs uppercase tracking-wider hover:bg-lime-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-center"
                              >
                                {isPendingCapacityFull ? 'Capacity Full' : `+ Import to Matrix (${pulledTournamentCandidates.length})`}
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                              {pulledTournamentCandidates.map((c) => (
                                <div
                                  key={c.id}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between gap-1.5 min-w-0"
                                >
                                  <span className="truncate">
                                    {c.name}
                                    {c.lockedPartnerName ? ` (Team: ${c.lockedPartnerName})` : ''}
                                  </span>
                                  {c.duprId && <span className="text-[9px] text-brand-lime font-bold shrink-0">{c.duprId}</span>}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* TAB 2: INSERT MANUALLY */}
                {rosterTab === 'manual' && (
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3.5 animate-fade-in shadow-inner min-w-0">
                    {isPendingCapacityFull && (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>
                          Maximum capacity of <strong>{maxPlayers} players</strong> reached. Adding new players is disabled. Remove an existing player or increase player slots above to add more.
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <User className="w-4 h-4 text-purple-400 shrink-0" /> Add Walk-in or Custom Player
                      </span>
                      <span className="text-[10px] text-slate-500 hidden sm:inline">
                        {isPendingCapacityFull
                          ? 'Capacity limit reached'
                          : 'Press Enter in any field to add quickly'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
                      {/* Name Field */}
                      <div className="space-y-1 sm:col-span-2 lg:col-span-2 min-w-0">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <User className="w-3 h-3 text-brand-lime shrink-0" /> Full Name <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder={isPendingCapacityFull ? 'Capacity full - adding disabled' : 'e.g. Juan dela Cruz'}
                          value={manualPlayerName}
                          disabled={isPendingCapacityFull}
                          onChange={(e) => setManualPlayerName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (!isPendingCapacityFull) handleAddManualPlayer();
                            }
                          }}
                          className="w-full min-w-0 bg-slate-950 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed focus:border-brand-lime text-white rounded-xl px-3.5 py-2 text-xs placeholder-slate-500 focus:outline-none transition-all font-medium"
                        />
                      </div>

                      {/* DUPR ID Field */}
                      <div className="space-y-1 min-w-0">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
                          <Trophy className="w-3 h-3 text-amber-400 shrink-0" /> <span className="truncate">DUPR ID (Optional)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. RGDK2E"
                          value={manualPlayerDupr}
                          disabled={isPendingCapacityFull}
                          onChange={(e) => setManualPlayerDupr(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (!isPendingCapacityFull) handleAddManualPlayer();
                            }
                          }}
                          className="w-full min-w-0 bg-slate-950 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed focus:border-amber-400 text-amber-300 font-mono rounded-xl px-3 py-2 text-xs placeholder-slate-500 focus:outline-none uppercase transition-all"
                        />
                      </div>

                      {/* Rating Field */}
                      <div className="space-y-1 min-w-0">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
                          <Star className="w-3 h-3 text-yellow-400 shrink-0" /> <span className="truncate">Rating (Optional)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 3.5"
                          value={manualPlayerRating}
                          disabled={isPendingCapacityFull}
                          onChange={(e) => setManualPlayerRating(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (!isPendingCapacityFull) handleAddManualPlayer();
                            }
                          }}
                          className="w-full min-w-0 bg-slate-950 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed focus:border-purple-400 text-white rounded-xl px-3 py-2 text-xs placeholder-slate-500 focus:outline-none transition-all font-medium"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-1 gap-2.5">
                      <div className="space-y-1 sm:space-y-0 sm:flex sm:items-center sm:gap-1.5">
                        <span className="text-[10px] text-slate-400 font-bold block sm:inline">Quick Skill:</span>
                        <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                          {['Beginner (2.0-2.5)', 'Intermediate (3.0-3.5)', 'Advanced (4.0+)'].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              disabled={isPendingCapacityFull}
                              onClick={() => {
                                setManualPlayerSkill(lvl);
                                const defaultRate = lvl.includes('2.0') ? '2.5' : lvl.includes('3.0') ? '3.5' : '4.2';
                                if (!manualPlayerRating) setManualPlayerRating(defaultRate);
                              }}
                              className={`px-2 py-1.5 sm:py-0.5 rounded-lg text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed text-center cursor-pointer ${
                                manualPlayerSkill === lvl
                                  ? 'bg-purple-600/30 text-purple-300 border border-purple-500/50'
                                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                              }`}
                            >
                              {lvl.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddManualPlayer}
                        disabled={isPendingCapacityFull || !manualPlayerName.trim()}
                        className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-brand-lime hover:bg-lime-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer shadow-md transition-all flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        <span>{isPendingCapacityFull ? 'Capacity Full' : 'Add Player'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* CURRENT PENDING ROSTER TABLE */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-brand-lime shrink-0" /> Active Matrix Roster ({pendingRoster.length} of {maxPlayers} Players)
                      </span>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        These players will be automatically paired into matches upon matrix launch.
                      </p>
                    </div>

                    {pendingRoster.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPendingRoster([])}
                        className="text-[11px] text-rose-400 hover:text-rose-300 font-bold hover:underline cursor-pointer"
                      >
                        Clear All ({pendingRoster.length})
                      </button>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        pendingRoster.length >= maxPlayers ? 'bg-emerald-400' : 'bg-brand-lime'
                      }`}
                      style={{ width: `${Math.min(100, (pendingRoster.length / (maxPlayers || 16)) * 100)}%` }}
                    />
                  </div>

                  {pendingRoster.length === 0 ? (
                    <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-center text-xs text-slate-500 space-y-1">
                      <Users className="w-6 h-6 text-slate-600 mx-auto" />
                      <div className="font-bold text-slate-400">No players in roster pool yet</div>
                      <div className="text-[11px] text-slate-500">
                        Pull attendees from an Open Play session above, or insert walk-in players manually.
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                      {pendingRoster.map((player, idx) => {
                        const initials = player.name
                          .split(' ')
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase() || 'P';

                        return (
                          <div
                            key={player.id || idx}
                            className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs flex items-center justify-between gap-2.5 group shadow-xs transition-all min-w-0"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-purple-500/20 border border-purple-500/40 text-purple-300 font-black text-xs flex items-center justify-center shrink-0">
                                {initials}
                              </div>
                              <div className="truncate min-w-0">
                                <div className="font-bold text-white truncate text-xs flex items-center gap-1.5">
                                  <span className="truncate">{player.name}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                                  {player.duprId ? (
                                    <span className="font-mono text-[9px] px-1.5 py-0.2 rounded font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                      {player.duprId}
                                    </span>
                                  ) : null}
                                  {player.duprRating ? (
                                    <DuprRatingBadge rating={player.duprRating} skillLevel={player.skillLevel} />
                                  ) : null}
                                  <span className="text-[9px] text-slate-500 capitalize">
                                    {player.skillLevel?.split(' ')[0] || player.type}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveFromRoster(player.id)}
                              title="Remove player from matrix"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* STICKY MODAL FOOTER */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-800 bg-slate-950/90 shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsCreateModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold cursor-pointer transition-colors text-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !matrixTitle.trim()}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand-lime hover:bg-lime-400 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer shadow-lg shadow-brand-lime/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Create & Launch Matrix</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE MATRIX CONFIRMATION MODAL OVERLAY */}
      {matrixToDelete && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto text-left">
          <div className="glass-panel border border-rose-500/40 rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl bg-slate-900 overflow-hidden m-auto my-auto relative animate-scale-up">
            {/* Header */}
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/90 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                  <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">Delete Match Matrix</h3>
                  <p className="text-[11px] text-slate-400">Permanent session removal</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingMatrix}
                onClick={() => setMatrixToDelete(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <div className="font-black text-sm text-white truncate">
                  {matrixToDelete.title}
                </div>
                <div className="flex items-center gap-3 text-slate-400 text-[11px] flex-wrap">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-brand-lime" />
                    {matrixToDelete.eventDate}
                  </span>
                  {matrixToDelete.startTime && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-brand-lime" />
                      {matrixToDelete.startTime} - {matrixToDelete.endTime}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 text-brand-lime" />
                    {matrixToDelete.maxParticipants} max
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  Are you sure you want to delete this Match Matrix? All scheduled games, rounds, attendance, and match results will be <strong>permanently removed</strong>. This action cannot be undone.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-800 bg-slate-950/90 shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3">
              <button
                type="button"
                disabled={isDeletingMatrix}
                onClick={() => setMatrixToDelete(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold cursor-pointer transition-colors text-center disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingMatrix}
                onClick={handleConfirmDeleteMatrix}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider cursor-pointer shadow-lg shadow-rose-600/30 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isDeletingMatrix ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Match Matrix</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default AdminMatchMatrixTab;
