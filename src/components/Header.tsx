import { useState, useEffect } from 'react';
import { Menu, X, ChevronRight, User, Flame, Building2, Trophy } from 'lucide-react';

interface HeaderProps {
  user: { uid?: string; name: string; email: string; role?: string; isAdmin?: boolean } | null;
  onLogout: () => void;
  setView: (view: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'profile' | 'openplay' | 'tournaments' | 'bootcamp' | 'client_onboarding' | 'privacy' | 'upload_receipt' | 'venue_pricing') => void;
  currentView?: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'profile' | 'openplay' | 'tournaments' | 'bootcamp' | 'client_onboarding' | 'privacy' | 'upload_receipt' | 'venue_pricing';
}

export default function Header({ user, onLogout, setView, currentView = 'landing' }: HeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavClick = (view: 'landing' | 'openplay' | 'tournaments' | 'bootcamp' | 'lookup' | 'profile' | 'venue_pricing', path: string, scrollTarget?: string) => {
    setIsOpen(false);
    window.history.pushState({}, '', path);
    setView(view);
    if (scrollTarget) {
      setTimeout(() => {
        const el = document.getElementById(scrollTarget);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>
      {/* Mobile Drawer Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs z-40 lg:hidden animate-fade-in"
        />
      )}

      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled || currentView !== 'landing'
            ? 'bg-dark-bg/90 backdrop-blur-md border-b border-dark-border py-3.5 sm:py-4 shadow-lg shadow-black/20'
            : 'bg-dark-bg/60 lg:bg-transparent backdrop-blur-md lg:backdrop-blur-none border-b border-slate-800/40 lg:border-none py-3.5 sm:py-4 lg:py-6'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 w-full">
            {/* Logo */}
            <div 
              onClick={() => handleNavClick('landing', '/')}
              className="flex items-center gap-2 group cursor-pointer flex-shrink-0"
            >
              <div className="relative">
                {/* Custom SVG Pickleball */}
                <svg
                  className="w-7 h-7 sm:w-8 sm:h-8 text-brand-lime transition-transform duration-500 group-hover:rotate-90"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
                  <circle cx="8" cy="8" r="0.75" />
                  <circle cx="16" cy="8" r="0.75" />
                  <circle cx="12" cy="12" r="0.75" />
                  <circle cx="8" cy="16" r="0.75" />
                  <circle cx="16" cy="16" r="0.75" />
                  <circle cx="12" cy="7.5" r="0.75" />
                  <circle cx="12" cy="16.5" r="0.75" />
                  <circle cx="7.5" cy="12" r="0.75" />
                  <circle cx="16.5" cy="12" r="0.75" />
                </svg>
                <div className="absolute inset-0 bg-brand-lime/25 blur-md rounded-full -z-10 group-hover:bg-brand-lime/40 transition duration-300"></div>
              </div>
              <span className="text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap">
                Book <span className="text-brand-lime">Picklecourt</span>
              </span>
            </div>

            {/* Desktop Nav Links */}
            <nav className="hidden lg:flex items-center gap-6 xl:gap-8 flex-shrink-0">
              <button
                type="button"
                onClick={() => handleNavClick('landing', '/?tab=courts', 'booking-widget')}
                className={`text-sm xl:text-base font-medium transition-colors cursor-pointer border-none bg-transparent font-sans relative py-1 whitespace-nowrap ${
                  currentView === 'landing' ? 'text-brand-lime font-semibold' : 'text-slate-300 hover:text-brand-lime'
                }`}
              >
                Booking
                {currentView === 'landing' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-lime rounded-full animate-fade-in" />
                )}
              </button>


              <button
                type="button"
                onClick={() => handleNavClick('tournaments', '/tournaments')}
                className={`text-sm xl:text-base font-medium transition-colors cursor-pointer border-none bg-transparent font-sans relative py-1 whitespace-nowrap flex items-center gap-1.5 ${
                  currentView === 'tournaments' ? 'text-brand-lime font-semibold' : 'text-slate-300 hover:text-brand-lime'
                }`}
              >
                <Trophy className="w-4 h-4 text-brand-lime" />
                <span>Tournaments</span>
                {currentView === 'tournaments' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-lime rounded-full animate-fade-in" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('bootcamp', '/bootcamp')}
                className={`text-sm xl:text-base font-medium transition-colors cursor-pointer border-none bg-transparent font-sans relative py-1 whitespace-nowrap flex items-center gap-1.5 ${
                  currentView === 'bootcamp' ? 'text-brand-lime font-semibold' : 'text-slate-300 hover:text-brand-lime'
                }`}
              >
                <Flame className="w-4 h-4 text-amber-400" />
                <span>Bootcamp</span>
                {currentView === 'bootcamp' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-lime rounded-full animate-fade-in" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('lookup', '/?view=lookup')}
                className={`text-sm xl:text-base font-medium transition-colors cursor-pointer border-none bg-transparent font-sans relative py-1 whitespace-nowrap ${
                  currentView === 'lookup' ? 'text-brand-lime font-semibold' : 'text-slate-300 hover:text-brand-lime'
                }`}
              >
                Check Status
                {currentView === 'lookup' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-lime rounded-full animate-fade-in" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('venue_pricing', '/?view=venue_pricing')}
                className={`text-sm xl:text-base font-semibold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer border-none bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-3 py-1 rounded-full font-sans relative whitespace-nowrap flex items-center gap-1.5 ${
                  currentView === 'venue_pricing' ? 'ring-2 ring-emerald-400 bg-emerald-500/20' : ''
                }`}
              >
                <Building2 className="w-4 h-4 text-emerald-400" />
                <span>For Venue Owners</span>
              </button>
            </nav>

            {/* Right CTAs */}
            <div className="hidden lg:flex items-center gap-3 xl:gap-4 flex-shrink-0">
              {user ? (
                <>
                  {(user.isAdmin || user.role === 'client_admin' || user.role === 'super_admin' || user.role === 'manager' || user.email.toLowerCase() === 'admin@picklepoint.com') && user.role !== 'player' && (
                    <button
                      onClick={() => {
                        window.history.pushState({}, '', '/pickle-admin');
                        setView('admin');
                      }}
                      className="text-xs xl:text-sm font-semibold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all px-3.5 py-1.5 xl:px-4 xl:py-2 rounded-full cursor-pointer shadow-md shadow-brand-lime/10 whitespace-nowrap flex-shrink-0"
                    >
                      Admin Dashboard
                    </button>
                  )}
                  <button
                    onClick={() => handleNavClick('profile', '/profile')}
                    className={`flex items-center gap-2 text-xs xl:text-sm font-semibold transition-all cursor-pointer border px-3.5 py-1.5 xl:px-4 xl:py-2 rounded-full shadow-sm whitespace-nowrap flex-shrink-0 ${
                      currentView === 'profile'
                        ? 'border-brand-lime bg-brand-lime/25 text-brand-lime ring-1 ring-brand-lime/30'
                        : 'border-brand-lime/40 bg-brand-lime/10 text-white hover:bg-brand-lime/20 hover:text-brand-lime'
                    }`}
                    title="View & Edit Profile Settings"
                  >
                    <User className="w-4 h-4 text-brand-lime flex-shrink-0" />
                    <span className="truncate max-w-[140px] xl:max-w-[180px]">{user.name}</span>
                  </button>
                  <button
                    onClick={onLogout}
                    className="text-xs xl:text-sm font-medium text-slate-400 hover:text-white transition-colors cursor-pointer border border-dark-border px-3.5 py-1.5 xl:px-4 xl:py-2 rounded-full hover:bg-dark-hover whitespace-nowrap flex-shrink-0"
                  >
                    Log Out
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setView('login')}
                    className="text-sm xl:text-base font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Log In
                  </button>
                  <button
                    onClick={() => setView('register')}
                    className="relative group px-4 py-2 xl:px-5 xl:py-2.5 rounded-full text-xs xl:text-sm font-semibold text-dark-bg bg-brand-lime overflow-hidden shadow-lg shadow-brand-lime/20 cursor-pointer whitespace-nowrap flex-shrink-0"
                  >
                    <span className="relative z-10 flex items-center gap-1">
                      Register <ChevronRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </span>
                    <div className="absolute inset-0 bg-white translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                  </button>
                </>
              )}
            </div>

            {/* Mobile & Tablet Hamburger Menu Button */}
            <div className="flex lg:hidden items-center flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-brand-lime transition-all cursor-pointer flex items-center justify-center shadow-md active:scale-95"
                aria-label="Toggle Navigation Menu"
              >
                {isOpen ? <X className="w-5 h-5 text-brand-lime" /> : <Menu className="w-5 h-5 text-brand-lime" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer Menu (Anchored directly to bottom edge of header) */}
        <div
          className={`lg:hidden absolute top-full left-0 right-0 z-50 bg-slate-950/98 backdrop-blur-2xl transition-all duration-300 border-b border-slate-800 shadow-2xl ${
            isOpen ? 'translate-y-0 opacity-100 pointer-events-auto visible' : '-translate-y-2 opacity-0 pointer-events-none invisible'
          }`}
        >
        <div className="px-4 pt-4 pb-8 space-y-4 shadow-2xl">
          <nav className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => handleNavClick('landing', '/?tab=courts', 'booking-widget')}
              className={`text-left w-full text-base font-medium py-2.5 border-b border-dark-border/50 cursor-pointer ${
                currentView === 'landing' ? 'text-brand-lime font-bold' : 'text-slate-200 hover:text-brand-lime'
              }`}
            >
              Booking
            </button>


            <button
              type="button"
              onClick={() => handleNavClick('tournaments', '/tournaments')}
              className={`text-left w-full text-base font-medium py-2.5 border-b border-dark-border/50 cursor-pointer flex items-center gap-2 ${
                currentView === 'tournaments' ? 'text-brand-lime font-bold' : 'text-slate-200 hover:text-brand-lime'
              }`}
            >
              <Trophy className="w-4 h-4 text-brand-lime" />
              <span>Tournaments</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('bootcamp', '/bootcamp')}
              className={`text-left w-full text-base font-medium py-2.5 border-b border-dark-border/50 cursor-pointer flex items-center gap-2 ${
                currentView === 'bootcamp' ? 'text-brand-lime font-bold' : 'text-slate-200 hover:text-brand-lime'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Bootcamp</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('lookup', '/?view=lookup')}
              className={`text-left w-full text-base font-medium py-2.5 border-b border-dark-border/50 cursor-pointer ${
                currentView === 'lookup' ? 'text-brand-lime font-bold' : 'text-slate-200 hover:text-brand-lime'
              }`}
            >
              Check Status
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('venue_pricing', '/?view=venue_pricing')}
              className="text-left w-full text-base font-semibold py-2.5 cursor-pointer text-emerald-400 flex items-center gap-2"
            >
              <Building2 className="w-4 h-4 text-emerald-400" />
              <span>For Venue Owners (Pricing)</span>
            </button>
          </nav>

          <div className="flex flex-col gap-3 pt-4">
            {user ? (
              <>
                {(user.isAdmin || user.role === 'client_admin' || user.role === 'super_admin' || user.role === 'manager' || user.email.toLowerCase() === 'admin@picklepoint.com') && user.role !== 'player' && (
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      window.history.pushState({}, '', '/pickle-admin');
                      setView('admin');
                    }}
                    className="w-full text-center py-3 rounded-full text-base font-semibold text-dark-bg bg-brand-lime shadow-md shadow-brand-lime/10 cursor-pointer"
                  >
                    Admin Dashboard
                  </button>
                )}
                <button
                  onClick={() => handleNavClick('profile', '/profile')}
                  className="w-full text-center py-3 rounded-full text-base font-semibold text-slate-200 bg-slate-900 border border-slate-800 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <User className="w-4 h-4 text-brand-lime" />
                  <span>My Profile ({user.name})</span>
                </button>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    onLogout();
                  }}
                  className="w-full text-center py-3 rounded-full text-base font-medium text-slate-400 hover:text-white border border-dark-border cursor-pointer"
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    setView('login');
                  }}
                  className="w-full text-center py-3 rounded-full text-base font-medium text-slate-300 hover:text-white border border-dark-border cursor-pointer"
                >
                  Log In
                </button>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    setView('register');
                  }}
                  className="w-full text-center py-3 rounded-full text-base font-semibold text-dark-bg bg-brand-lime shadow-lg shadow-brand-lime/10 cursor-pointer"
                >
                  Register
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
    </>
  );
}
