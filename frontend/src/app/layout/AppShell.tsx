import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { ConnectivityChip } from '@/components';
import { Icon, Logo } from '@/design-system';
import { useAuth } from '@/features/auth';
import { defectKeys, defectService } from '@/features/defects/services/defectService';
import { lotKeys, lotService } from '@/features/lots/services/lotService';
import { LOCALES, useI18n, type Locale } from '@/i18n';
import { IS_MOCK } from '@/lib/api';
import { useNetwork } from '@/lib/offline';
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

/** App shell of the design reference: black labelled sidebar, glass header, hold strip, bottom nav on phones. */
export function AppShell() {
  const { t, locale, setLocale, dir } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, can } = useAuth();
  const { online } = useNetwork();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobNav, setMobNav] = useState(false);
  const [menu, setMenu] = useState<null | 'site' | 'user'>(null);
  const [query, setQuery] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Badges come from the server: defects awaiting triage, lots on hold.
  const triage = useQuery({
    queryKey: defectKeys.list({ preset: 'mine', page: 1 }),
    queryFn: () => defectService.list({ preset: 'mine', page: 1 }),
    enabled: can('defect.view'),
    staleTime: 60_000,
  });
  const held = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held, enabled: can('lot.view'), refetchInterval: 60_000 });
  const badgeOf = (n: NavItem) => (n.badge === 'triage' ? triage.data?.summary.awaitingTriage : n.badge === 'held' ? held.data?.length : undefined);

  useEffect(() => {
    setMobNav(false);
    setMenu(null);
  }, [pathname]);

  // "/" focuses global search (design reference keyboard shortcut)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const v = query.trim().toUpperCase();
    if (!v) return;
    if (v.startsWith('LOT-')) navigate(`/lots/${v}`);
    else if (v.startsWith('DEF-')) navigate(`/defects/${v}`);
    else if (v.startsWith('INS-')) navigate(`/inspections/${v}`);
    else navigate(`/defects?q=${encodeURIComponent(query.trim())}`);
    setQuery('');
  };

  let n = 0;
  return (
    <div id="frame" className="dev-desktop">
      <div className="app" dir={dir} lang={locale}>
        <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
          {t('shell.skip')}
        </a>
        <aside className={cx('sb', collapsed && 'col', mobNav && 'mob')} aria-label={t('shell.primaryNav')}>
          <div className="sb-top">
            <Link className="logo" to="/dashboard" aria-label={t('shell.brand')}>
              <Logo />
              <span className="wordmark">Crucible</span>
            </Link>
          </div>
          <nav className="sb-scroll" aria-label={t('shell.primaryNav')}>
            {NAV_GROUPS.map((g) => {
              const items = g.items.filter((i) => i.future || !i.action || can(i.action));
              if (!items.length) return null;
              return (
                <div key={g.labelKey}>
                  <div className="nav-g">{t(g.labelKey)}</div>
                  {items.map((i) => {
                    n += 1;
                    const on = isActive(i, pathname);
                    const b = badgeOf(i);
                    return (
                      <div key={i.to}>
                        <Link to={i.to} className={cx('nav', on && 'on')} data-tip={t(i.labelKey)} aria-current={on ? 'page' : undefined}>
                          <span className="nav-n">{String(n).padStart(2, '0')}</span>
                          <Icon name={i.icon} />
                          <span className="nav-l">{t(i.labelKey)}</span>
                          {b ? <span className="nav-c">{b}</span> : null}
                        </Link>
                        {on && i.sub && (
                          <div className="sub">
                            {contextualSub(i, pathname, t)
                              .filter((x) => !x.action || can(x.action))
                              .map((x) => (
                                <NavLink key={x.to} to={x.to} end={x.end} className={({ isActive: a }) => (a ? 'on' : undefined)}>
                                  {x.label ?? t(x.labelKey)}
                                </NavLink>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </nav>
          <div className="sb-foot">
            <div className="sb-site">
              <Icon name="factory" />
              <div>
                <div className="lbl">{t('ui.site')}</div>
                <b>{user?.site.name ?? '—'}</b>
              </div>
            </div>
            <button type="button" className="nav" data-tip={t(collapsed ? 'ui.expand' : 'ui.collapse')} onClick={() => setCollapsed((c) => !c)} aria-pressed={collapsed}>
              <Icon name="panel" className="flip" />
              <span className="nav-l">{t(collapsed ? 'ui.expand' : 'ui.collapse')}</span>
            </button>
          </div>
        </aside>
        {mobNav && <div className="drawer-scrim" style={{ zIndex: 69 }} onClick={() => setMobNav(false)} aria-hidden />}

        <div className="main">
          <header className="hd">
            <button type="button" className="ib hd-menu" aria-label={t('shell.menu')} aria-expanded={mobNav} onClick={() => setMobNav((m) => !m)}>
              <Icon name="menu" />
            </button>
            <div className="rel">
              <button type="button" className="sel-site" aria-expanded={menu === 'site'} onClick={() => setMenu(menu === 'site' ? null : 'site')}>
                <Icon name="factory" />
                <span>
                  <small>{t('ui.site')}</small>
                  <b>{user?.site.name ?? '—'}</b>
                </span>
                <Icon name="chevd" />
              </button>
              {menu === 'site' && (
                <div className="menu glass" style={{ insetInlineStart: 0, insetInlineEnd: 'auto' }}>
                  <h4>{t('ui.site')}</h4>
                  {(user?.siteScope.length ? user.siteScope : user ? [user.site] : []).map((s) => (
                    <button key={s.id} type="button" className={cx('opt', s.id === user?.site.id && 'on')} onClick={() => setMenu(null)}>
                      <Icon name="factory" />
                      {s.name}
                      <small>{s.id}</small>
                    </button>
                  ))}
                  {user && user.siteScope.length <= 1 && (
                    <button type="button" className="opt" disabled style={{ opacity: 0.55 }}>
                      <Icon name="lock" />
                      {t('ui.sitesNotAssigned')}
                    </button>
                  )}
                </div>
              )}
            </div>
            <form className="search" role="search" onSubmit={onSearch}>
              <label className="sr" htmlFor="gsearch">{t('shell.search.label')}</label>
              <Icon name="search" />
              <input id="gsearch" ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui.search')} dir="auto" />
              <kbd>/</kbd>
            </form>
            <span className="hd-sp" />
            <div className="hd-r">
              <ConnectivityChip />
              <div className="seg" role="group" aria-label={t('shell.language')}>
                {LANG_ORDER.filter((l) => LOCALES.includes(l)).map((l) => (
                  <button key={l} type="button" lang={l} className={l === locale ? 'on' : undefined} aria-pressed={l === locale} title={t(`shell.languages.${l}`)} onClick={() => setLocale(l)}>
                    {LANG_LABEL[l]}
                  </button>
                ))}
              </div>
              <div className="seg" role="group" aria-label={t('ui.theme.dark')}>
                <button type="button" className={theme === 'light' ? 'on' : undefined} aria-pressed={theme === 'light'} aria-label={t('ui.theme.light')} onClick={() => setTheme('light')}>
                  <Icon name="sun" />
                </button>
                <button type="button" className={theme === 'dark' ? 'on' : undefined} aria-pressed={theme === 'dark'} aria-label={t('ui.theme.dark')} onClick={() => setTheme('dark')}>
                  <Icon name="moon" />
                </button>
              </div>
              <Link to="/notifications" className="ib" aria-label={t('ui.nav.notif')}>
                <Icon name="bell" />
              </Link>
              <Link to="/admin" className="ib hlp" aria-label={t('ui.help')}>
                <Icon name="help" />
              </Link>
              {user && (
                <div className="rel">
                  <button type="button" className="user" aria-expanded={menu === 'user'} onClick={() => setMenu(menu === 'user' ? null : 'user')}>
                    <span className="av">{user.initials}</span>
                    <span>
                      <b>{user.name}</b>
                      <small>{t(`enums.role.${user.role}`)}</small>
                    </span>
                  </button>
                  {menu === 'user' && (
                    <div className="menu glass" style={{ padding: 12, minWidth: 260 }}>
                      <h4>{t(`enums.role.${user.role}`)}</h4>
                      <p style={{ margin: '4px 10px 8px', fontSize: 13 }}>
                        <b>{user.name}</b> · <span className="id">{user.workId}</span>
                      </p>
                      <p className="help" style={{ margin: '0 10px 4px' }}>{t('ui.signOutNote')}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>
          <HoldStrip />
          {!online && (
            <div className="holdstrip" role="status" style={{ background: 'var(--warn-soft)', color: 'var(--ink)', borderBottom: '2px solid var(--warn-fill)' }}>
              <Icon name="wifioff" /> <span style={{ textTransform: 'none', letterSpacing: 0 }}>{t('shell.offlineBanner')}</span>
            </div>
          )}
          <main className="pg" id="main" ref={mainRef} tabIndex={-1}>
            <Outlet />
            <ScrollRestoration />
          </main>
        </div>

        <nav className="bn" aria-label={t('shell.mobileNav')}>
          <NavLink to="/dashboard" className={({ isActive: a }) => (a ? 'on' : undefined)}>
            <Icon name="dash" />
            <span>{t('ui.bottom.dash')}</span>
          </NavLink>
          <NavLink to="/inspections" end className={({ isActive: a }) => (a ? 'on' : undefined)}>
            <Icon name="insp" />
            <span>{t('ui.bottom.insp')}</span>
          </NavLink>
          <NavLink to="/defects/new" className={({ isActive: a }) => (a ? 'on' : undefined)}>
            <Icon name="plus" />
            <span>{t('ui.bottom.report')}</span>
          </NavLink>
          <NavLink to="/defects" end className={({ isActive: a }) => (a ? 'on' : undefined)}>
            <Icon name="defect" />
            <span>{t('ui.bottom.defects')}</span>
          </NavLink>
          <button type="button" onClick={() => setMobNav(true)}>
            <Icon name="menu" />
            <span>{t('ui.bottom.menu')}</span>
          </button>
        </nav>

        {IS_MOCK && (
          <Suspense fallback={null}>
            <ScenarioPanel />
          </Suspense>
        )}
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
