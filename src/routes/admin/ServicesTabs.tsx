import { NavLink, Outlet } from 'react-router-dom'

const TABS = [
  { to: '/admin/services', label: 'Services', end: true },
  { to: '/admin/services/groups', label: 'Groups', end: false },
] as const

// Services and their groups are managed together under one "Services" menu
// item: a tab bar over the two existing pages (services at /admin/services,
// groups at /admin/services/groups; the old /admin/groups redirects there).
export function ServicesTabs() {
  return (
    <div className="min-w-0">
      <nav className="mb-6 flex gap-1 border-b border-slate-200" aria-label="Services sections">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ' +
              (isActive
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700')
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
