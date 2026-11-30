import React, { useMemo } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useLocale } from '@graphcore/shared'
import {
  Server,
  HardDrive,
  Camera,
  Shield,
  Key,
  Network,
  Activity,
  ListTodo,
  CloudCog,
  Globe,
  Share2,
  Scale,
  Layers,
  FileKey,
  AtSign,
  TableProperties,
  Lock,
} from 'lucide-react'

type TabDef = {
  to: string
  labelKey: string
  icon: React.ComponentType<{ className?: string }>
}

const GROUP_DEFS: { id: string; labelKey: string; tabs: TabDef[] }[] = [
  {
    id: 'compute',
    labelKey: 'cloud.group.compute',
    tabs: [
      { to: '/cloud/providers', labelKey: 'cloud.nav.providers', icon: CloudCog },
      { to: '/cloud/servers', labelKey: 'cloud.nav.servers', icon: Server },
      {
        to: '/cloud/placement-groups',
        labelKey: 'cloud.nav.placementGroups',
        icon: Layers,
      },
    ],
  },
  {
    id: 'storage',
    labelKey: 'cloud.group.storage',
    tabs: [
      { to: '/cloud/volumes', labelKey: 'cloud.nav.volumes', icon: HardDrive },
      { to: '/cloud/snapshots', labelKey: 'cloud.nav.snapshots', icon: Camera },
    ],
  },
  {
    id: 'network',
    labelKey: 'cloud.group.network',
    tabs: [
      { to: '/cloud/networks', labelKey: 'cloud.nav.networks', icon: Network },
      { to: '/cloud/primary-ips', labelKey: 'cloud.nav.primaryIps', icon: Globe },
      {
        to: '/cloud/floating-ips',
        labelKey: 'cloud.nav.floatingIps',
        icon: Share2,
      },
      {
        to: '/cloud/load-balancers',
        labelKey: 'cloud.nav.loadBalancers',
        icon: Scale,
      },
      { to: '/cloud/dns', labelKey: 'cloud.nav.dns', icon: AtSign },
    ],
  },
  {
    id: 'security',
    labelKey: 'cloud.group.security',
    tabs: [
      { to: '/cloud/vpn', labelKey: 'cloud.nav.vpn', icon: Lock },
      { to: '/cloud/firewalls', labelKey: 'cloud.nav.firewalls', icon: Shield },
      {
        to: '/cloud/certificates',
        labelKey: 'cloud.nav.certificates',
        icon: FileKey,
      },
      { to: '/cloud/ssh-keys', labelKey: 'cloud.nav.sshKeys', icon: Key },
    ],
  },
  {
    id: 'ops',
    labelKey: 'cloud.group.ops',
    tabs: [
      { to: '/cloud/activity', labelKey: 'cloud.nav.activity', icon: Activity },
      { to: '/cloud/jobs', labelKey: 'cloud.nav.jobs', icon: ListTodo },
      { to: '/cloud/parity', labelKey: 'cloud.nav.parity', icon: TableProperties },
    ],
  },
]

const CloudLayout: React.FC = () => {
  const { t } = useLocale()

  const groups = useMemo(
    () =>
      GROUP_DEFS.map((g) => ({
        id: g.id,
        label: t(g.labelKey),
        tabs: g.tabs.map((tab) => ({
          to: tab.to,
          label: t(tab.labelKey),
          icon: tab.icon,
        })),
      })),
    [t]
  )

  return (
    <div className="flex h-full overflow-hidden">
      <aside className="w-[200px] shrink-0 overflow-y-auto border-r border-slate-800/80 bg-[#0c1218]">
        <div className="border-b border-slate-800/80 px-3 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('cloud.resources')}
          </div>
          <div className="mt-0.5 text-[13px] font-semibold text-slate-100">
            {t('cloud.cloud')}
          </div>
        </div>
        <nav className="space-y-3 p-2" aria-label={t('cloud.resources')}>
          {groups.map((group) => (
            <div key={group.id}>
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.tabs.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded px-2 py-1.5 text-[12.5px] ${
                        isActive
                          ? 'bg-red-600/15 font-medium text-red-400'
                          : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-5">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export default CloudLayout
