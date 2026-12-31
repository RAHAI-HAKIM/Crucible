import { useQuery } from '@tanstack/react-query';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { ConnectivityChip, Illustration, RouteFrame } from '@/components';
import { Button, Icon, Logo, useToast } from '@/design-system';
import { publishActiveUser, useAuth } from '@/features/auth';
import { SwitchUserDialog } from '@/features/auth/components/SwitchUserDialog';
import { defectKeys, defectService } from '@/features/defects/services/defectService';
import { lotKeys, lotService } from '@/features/lots/services/lotService';
import { LOCALES, useI18n, type Locale, type MessageKey } from '@/i18n';
import { apiClient, IS_MOCK, isApiError } from '@/lib/api';
import { syncQueue, useNetwork } from '@/lib/offline';
import { BACKEND_READY } from '@/lib/readiness';
import { useTheme } from '@/lib/theme';
import { cx } from '@/lib/utils/cx';
import { NAV_GROUPS, type NavItem } from '../navigation';
import { HoldStrip } from './HoldStrip';
import { SessionExpiredDialog } from './SessionExpiredDialog';

// Prototype controls are code-split and only loaded in mock mode.
const ScenarioPanel = lazy(() => import('./ScenarioPanel'));

const LANG_LABEL: Record<Locale, string> = { en: 'EN', fr: 'FR', ar: 'ع' };
const LANG_ORDER: Locale[] = ['en', 'fr', 'ar'];
const isActive = (item: NavItem, path: string) => item.match.some((m) => path === m || path.startsWith(`${m}/`));

/** Essential destinations shown in the top bar; the full structure lives in the navigation panel. */
const TOP_LINKS = ['/dashboard', '/inspections', '/defects', '/lots'];

/**
 * App shell, "Clear ice": a minimal top bar (logo, essential links, search, status, account) and a
 * logo-triggered vertical navigation panel with the complete structure. No permanent sidebar.
 * The panel closes on logo click, outside click, Escape or navigation; focus returns to the logo.
 */
/**
 * Minimal sign-out (Stage 6.2, Q3), not F1's fast user switch. Synchronization stops first and a replay already sent
 * is given a few seconds to finish, so the logout does not race it (Stage 6.2.1). Every pending item stays on the
 * device for its owner. Then the existing endpoint is called and the login page opens.
 *
 * Outcomes: 204, signed out; 401, the server session had already ended, so the user is signed out as well. Any
 * other failure (offline, server error) means the server session is still active: the app stays, says so, and the
 * queue resumes for the same user, and other tabs are not told anything.
 */
const SIGN_OUT_DRAIN_MS = 5000;
type SignOutResult = 'signed_out' | 'not_signed_out';

async function signOut(next?: string): Promise<SignOutResult> {
  const owner = syncQueue.getSnapshot().current;
  await syncQueue.stop(SIGN_OUT_DRAIN_MS);
  try {
    await apiClient.post('/auth/logout');
  } catch (e) {
    if (!(isApiError(e) && e.kind === 'unauthorised')) {
      syncQueue.setCurrentUser(owner);
      return 'not_signed_out';
    }
  }
  // confirmed (204) or no server session left (401): other tabs drop this user's state (Stage 6.2.3)
  publishActiveUser('');
  window.location.href = IS_MOCK ? '/' : `/accounts/login/${next ? `?next=${encodeURIComponent(next)}` : ''}`;
  return 'signed_out';
}

export function AppShell() {
  const { t, locale, setLocale, dir } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, can } = useAuth();
  const { online } = useNetwork();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [menu, setMenu] = useState<null | 'site' | 'user'>(null);
  const [query, setQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const toast = useToast();
  const [switching, setSwitching] = useState(false);
  const onSignOut = async (next?: string) => {
    setSigningOut(true);
    if ((await signOut(next)) === 'not_signed_out') {
      setSigningOut(false);
      toast.show('bad', t('shell.signOutFailed.title'), t('shell.signOutFailed.body'));
    }
  };
  const mainRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // Badges come from the server: defects awaiting triage, lots on hold.
  const triage = useQuery({
    queryKey: defectKeys.list({ preset: 'mine', page: 1 }),
    queryFn: () => defectService.list({ preset: 'mine', page: 1 }),
    enabled: can('defect.view'),
    staleTime: 60_000,
  });
  const held = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held, enabled: can('lot.view'), refetchInterval: 60_000 });
  const badgeOf = (n: NavItem) => (n.badge === 'triage' ? triage.data?.summary.awaitingTriage : n.badge === 'held' ? held.data?.length : undefined);

  const closeNav = (refocus = true) => {
    setNavOpen(false);
    if (refocus) requestAnimationFrame(() => logoRef.current?.focus());
  };

  useEffect(() => {
    setNavOpen(false);
    setMenu(null);
  }, [pathname]);

  // The top bar gains a hairline only once the page scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Move focus into the panel when it opens.
  useEffect(() => {
    if (!navOpen) return;
    const id = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('a[aria-current="page"], .navp-l')?.focus());
    return () => cancelAnimationFrame(id);
  }, [navOpen]);

  // Close the account menu on outside click.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menu]);

  // "/" focuses global search; Escape closes the panel or menus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setMenu(null);
        setNavOpen((o) => {
          if (o) requestAnimationFrame(() => logoRef.current?.focus());
          return false;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep keyboard focus inside the open panel.
  const onPanelKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || !panelRef.current) return;
    const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
    if (!f.length) return;
    const first = f[0]!, last = f[f.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const v = query.trim().toUpperCase();
    if (!v) return;
    if (v.startsWith('LOT-')) navigate(`/lots/${v}`);
    else if (v.startsWith('DEF-')) navigate(`/defects/${v}`);
    else if (v.startsWith('INS-')) navigate(`/inspections/${v}`);
    else if (v.startsWith('NCR-')) navigate(`/ncr/${v}`);
    else if (/^(WO|OF)-/.test(v) && can('lot.view')) navigate(`/lots?workOrder=${encodeURIComponent(query.trim())}`);
    else navigate(`/defects?q=${encodeURIComponent(query.trim())}`);
    setQuery('');
  };

  const allItems = NAV_GROUPS.flatMap((g) => g.items);
  const topItems = TOP_LINKS.map((to) => allItems.find((i) => i.to === to)).filter((i): i is NavItem => !!i && (!i.action || can(i.action)));
  const desc = (i: NavItem) => t(`ui.nv.d.${i.labelKey.split('.').pop()}` as MessageKey);

  const brand = (
    <>
      <span className="top-mark"><Logo /></span>
      <span className="wordmark">Crucible</span>
      <span className={cx('burger', navOpen && 'x')} aria-hidden><i /><i /></span>
    </>
  );

  return (
    <div id="frame" className="dev-desktop">
      <div className="app topnav" dir={dir} lang={locale}>
        <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
          {t('shell.skip')}
        </a>

        <header className={cx('top', scrolled && 'scrolled')} inert={navOpen}>
          <button ref={logoRef} type="button" className="top-logo" aria-expanded={navOpen} aria-controls="navpanel" aria-label={`Crucible · ${t('ui.nv.open')}`} onClick={() => setNavOpen(true)}>
            {brand}
          </button>
          <nav className="top-links" aria-label={t('shell.primaryNav')}>
            {topItems.map((i) => {
              const on = isActive(i, pathname);
              const b = badgeOf(i);
              return (
                <Link key={i.to} to={i.to} className={cx('tnl', on && 'on')} aria-current={on ? 'page' : undefined}>
                  {t(i.labelKey)}
                  {b ? <span className="tnl-c" aria-label={String(b)}>{b}</span> : null}
                </Link>
              );
            })}
          </nav>
          <span className="hd-sp" />
          <form className="search" role="search" onSubmit={onSearch}>
            <label className="sr" htmlFor="gsearch">{t('shell.search.label')}</label>
            <Icon name="search" />
            <input id="gsearch" ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui.search')} dir="auto" />
            <kbd>/</kbd>
          </form>
          <ConnectivityChip />
          <Link to="/notifications" className="ib" aria-label={t('ui.nav.notif')}>
            <Icon name="bell" />
          </Link>
          {user && (
            <div className="rel" ref={userRef}>
              <button type="button" className="user" aria-expanded={menu === 'user'} aria-haspopup="true" onClick={() => setMenu(menu === 'user' ? null : 'user')}>
                <span className="av">{user.initials}</span>
                <span className="user-t">
                  <b>{user.name}</b>
                  <small>{t(`enums.role.${user.role}`)}</small>
                </span>
              </button>
              {menu === 'user' && (
                <div className="menu acct">
                  <div className="acct-h">
                    <span className="av lg">{user.initials}</span>
                    <div>
                      <b>{user.name}</b>
                      <small>{t(`enums.role.${user.role}`)} · <span className="id">{user.workId}</span></small>
                    </div>
                  </div>
                  <div className="acct-r">
                    <span className="acct-l">{t('ui.site')}</span>
                    <span className="acct-v"><Icon name="factory" />{user.site.name}</span>
                  </div>
                  <div className="acct-r">
                    <span className="acct-l">{t('ui.nv.lang')}</span>
                    <div className="seg" role="group" aria-label={t('shell.language')}>
                      {LANG_ORDER.filter((l) => LOCALES.includes(l)).map((l) => (
                        <button key={l} type="button" lang={l} className={l === locale ? 'on' : undefined} aria-pressed={l === locale} title={t(`shell.languages.${l}`)} onClick={() => setLocale(l)}>
                          {LANG_LABEL[l]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="help acct-n">{t('ui.langNote')}</p>
                  <div className="acct-r">
                    <span className="acct-l">{t('ui.nv.theme')}</span>
                    <div className="seg" role="group" aria-label={t('ui.nv.theme')}>
                      <button type="button" className={theme === 'light' ? 'on' : undefined} aria-pressed={theme === 'light'} aria-label={t('ui.theme.light')} onClick={() => setTheme('light')}>
                        <Icon name="sun" />
                      </button>
                      <button type="button" className={theme === 'dark' ? 'on' : undefined} aria-pressed={theme === 'dark'} aria-label={t('ui.theme.dark')} onClick={() => setTheme('dark')}>
                        <Icon name="moon" />
                      </button>
                    </div>
                  </div>
                  <p className="help acct-n">{t('ui.signOutNote')}</p>
                  {/* shared tablet: the next user signs in with a password and comes back to this page; with a badge once the server can */}
                  <Button size="sm" variant="secondary" icon={<Icon name="user" />} disabled={signingOut} onClick={() => (BACKEND_READY.badgeSwitch ? setSwitching(true) : void onSignOut(pathname))}>
                    {t('shell.switchUser')}
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Icon name="key" />} loading={signingOut} onClick={() => void onSignOut()}>
                    {t('shell.signOut')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Navigation panel: complete structure, opened from the logo. */}
        <div className={cx('navp-scrim', navOpen && 'open')} onClick={() => closeNav()} aria-hidden />
        <aside id="navpanel" ref={panelRef} className={cx('navp', navOpen && 'open')} aria-label={t('ui.nv.title')} inert={!navOpen} onKeyDown={onPanelKey}>
          <div className="navp-h">
            <button type="button" className="top-logo" aria-expanded={navOpen} aria-controls="navpanel" aria-label={`Crucible · ${t('ui.nv.close')}`} onClick={() => closeNav()}>
              {brand}
            </button>
          </div>
          <nav className="navp-b" aria-label={t('shell.primaryNav')}>
            {NAV_GROUPS.map((g) => {
              const items = g.items.filter((i) => i.future || !i.action || can(i.action));
              if (!items.length) return null;
              return (
                <section key={g.labelKey} className="navp-sec">
                  <h2 className="navp-g">{t(g.labelKey)}</h2>
                  {items.map((i) => {
                    const on = isActive(i, pathname);
                    const b = badgeOf(i);
                    const subs = i.sub ? contextualSub(i, pathname, t).filter((x) => !x.action || can(x.action)) : [];
                    return (
                      <div key={i.to} className="navp-i">
                        <Link to={i.to} className={cx('navp-l', on && 'on', i.future && 'fut')} aria-current={on ? 'page' : undefined}>
                          <span className="navp-ic"><Icon name={i.icon} /></span>
                          <span className="navp-t">
                            <b>{t(i.labelKey)}</b>
                            <small>{i.future ? t('ui.nv.soon') : desc(i)}</small>
                          </span>
                          {b ? <span className="nav-c">{b}</span> : null}
                        </Link>
                        {subs.length > 0 && (
                          <div className="navp-sub">
                            {subs.map((x) => (
                              <NavLink key={x.to} to={x.to} end={x.end} className={({ isActive: a }) => (a ? 'on' : undefined)}>
                                {x.label ?? t(x.labelKey)}
                              </NavLink>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </nav>
          <div className="navp-f">
            <Illustration kind="shaft" className="navp-art" />
            <div className="navp-site">
              <Icon name="factory" />
              <div>
                <small>{t('ui.site')}</small>
                <b>{user?.site.name ?? '—'}</b>
              </div>
            </div>
          </div>
        </aside>

        <div className="main" inert={navOpen}>
          <HoldStrip />
          {!online && (
            <div className="holdstrip offline" role="status">
              <Icon name="wifioff" /> <span>{t(OFFLINE_QUEUE_ENABLED ? 'shell.offlineBanner' : 'shell.offlineBannerNoQueue')}</span>
            </div>
          )}
          <main className="pg" id="main" ref={mainRef} tabIndex={-1}>
            <RouteFrame key={pathname} scope={mainRef}>
              <Outlet />
            </RouteFrame>
            <ScrollRestoration />
          </main>
        </div>

        <nav
          className="bn"
          aria-label={t('shell.mobileNav')}
          inert={navOpen}
          // one column per visible entry plus Menu, so hidden entries leave no gap
          style={{ gridTemplateColumns: `repeat(${1 + (['dashboard.view', 'inspection.view', 'defect.report', 'defect.view'] as const).filter((a) => can(a)).length}, 1fr)` }}
        >
          {can('dashboard.view') && (
            <NavLink to="/dashboard" className={({ isActive: a }) => (a ? 'on' : undefined)}>
              <Icon name="dash" />
              <span>{t('ui.bottom.dash')}</span>
            </NavLink>
          )}
          {can('inspection.view') && (
            <NavLink to="/inspections" end className={({ isActive: a }) => (a ? 'on' : undefined)}>
              <Icon name="insp" />
              <span>{t('ui.bottom.insp')}</span>
            </NavLink>
          )}
          {can('defect.report') && (
            <NavLink to="/defects/new" className={({ isActive: a }) => (a ? 'on' : undefined)}>
              <Icon name="plus" />
              <span>{t('ui.bottom.report')}</span>
            </NavLink>
          )}
          {can('defect.view') && (
            <NavLink to="/defects" end className={({ isActive: a }) => (a ? 'on' : undefined)}>
              <Icon name="defect" />
              <span>{t('ui.bottom.defects')}</span>
            </NavLink>
          )}
          <button type="button" onClick={() => setNavOpen(true)} aria-expanded={navOpen} aria-controls="navpanel">
            <Icon name="menu" />
            <span>{t('ui.bottom.menu')}</span>
          </button>
        </nav>

        {IS_MOCK && (
          <Suspense fallback={null}>
            <ScenarioPanel />
          </Suspense>
        )}
        {switching && <SwitchUserDialog onClose={() => setSwitching(false)} />}
        <SessionExpiredDialog />
      </div>
    </div>
  );
}

type SubLink = NonNullable<NavItem['sub']>[number] & { label?: string };
/** Reference sidebar: while an inspection is open, its execution, matrix and record appear under Inspections. */
function contextualSub(item: NavItem, pathname: string, t: ReturnType<typeof useI18n>['t']): SubLink[] {
  const base: SubLink[] = item.sub ?? [];
  const m = item.to === '/inspections' ? /^\/inspections\/(INS-[\w-]+)/.exec(pathname) : null;
  if (!m) return base;
  const id = m[1]!;
  const short = id.replace(/^INS-\d{4}-/, 'INS-');
  const extra: SubLink[] = [
    { to: `/inspections/${id}/execute`, labelKey: 'ui.sub.exec', label: `${t('inspections.steps.execute')} · ${short}`, action: 'inspection.execute' },
    { to: `/inspections/${id}/results`, labelKey: 'ui.sub.matrix' },
    { to: `/inspections/${id}`, labelKey: 'ui.sub.record', end: true },
  ];
  return [...base.slice(0, 2), ...extra, ...base.slice(2)];
}
