import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Power,
  PowerOff,
  RotateCcw,
  Trash2,
  MoreHorizontal,
  Server,
  Cpu,
  Loader2,
} from 'lucide-react'
import { apiService } from '../../services/api'
import {
  type VpsServerType,
  VPS_POPULAR_FALLBACK,
} from '../../lib/vpsCatalog'
import { useCurrency, useLocale } from '@graphcore/shared'
import {
  CloudEmptyState,
  CloudError,
  CloudLoading,
  CloudPageHeader,
  CloudStatusPill,
  cloudBtnGhost,
  cloudBtnPrimary,
  cloudPanelClass,
  cloudTableWrap,
  cloudTd,
  cloudTh,
  cloudThead,
  cloudTr,
} from './cloudUi'
import CloudProvisionWizard, {
  type AppTemplate,
  type CatalogImage,
  type CatalogRegion,
  type Provider,
  type SshKey,
} from './CloudProvisionWizard'

type ServerRow = {
  id: string
  name: string
  status: string
  server_type?: string
  image?: string
  location?: string
  ipv4?: string
  ipv6?: string
  provider_id?: string
  cost_provider?: number | null
  price_retail?: number | null
  currency?: string
  metadata?: Record<string, any>
  labels?: Record<string, string>
}

function serverMeta(r: ServerRow) {
  const m = r.metadata || {}
  return {
    cores: m.cores as number | undefined,
    memoryGb: m.memoryGb as number | undefined,
    diskGb: m.diskGb as number | undefined,
    bandwidthTb: m.bandwidthTb as number | undefined,
    weeklyBackups: Boolean(m.weeklyBackups),
    priceYearlyUsd: m.priceYearlyUsd as number | undefined,
    features: Array.isArray(m.features) ? (m.features as string[]) : [],
  }
}

const ADVANCED_ACTION_KEYS: [string, string][] = [
  ['reset', 'cloud.act.reset'],
  ['resize', 'cloud.act.resize'],
  ['rebuild', 'cloud.act.rebuild'],
  ['enable_rescue', 'cloud.act.rescueOn'],
  ['disable_rescue', 'cloud.act.rescueOff'],
  ['rename', 'cloud.act.rename'],
  ['labels', 'cloud.act.labels'],
  ['change_protection', 'cloud.act.protection'],
  ['attach_iso', 'cloud.act.isoAttach'],
  ['detach_iso', 'cloud.act.isoDetach'],
  ['request_console', 'cloud.act.console'],
  ['enable_backup', 'cloud.act.backupOn'],
  ['disable_backup', 'cloud.act.backupOff'],
  ['metrics', 'cloud.act.metrics'],
]

const CloudServersPage: React.FC = () => {
  const { t } = useLocale()
  const { formatAmount, fxHint } = useCurrency()
  const [rows, setRows] = useState<ServerRow[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
  const [sshKeys, setSshKeys] = useState<SshKey[]>([])
  const [images, setImages] = useState<CatalogImage[]>([])
  const [regions, setRegions] = useState<CatalogRegion[]>([])
  const [sizes, setSizes] = useState<VpsServerType[]>([])
  const [appTemplates, setAppTemplates] = useState<AppTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [catalogProviderId, setCatalogProviderId] = useState('')
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)

  const loadCatalog = useCallback(async (providerId: string) => {
    if (!providerId) return
    setCatalogProviderId(providerId)
    try {
      const [img, reg, typ, apps] = await Promise.all([
        apiService.cloudCatalog('images', providerId).catch(() => ({ data: [] })),
        apiService.cloudCatalog('regions', providerId).catch(() => ({ data: [] })),
        apiService.cloudCatalog('server-types', providerId).catch(() => ({ data: [] })),
        apiService
          .cloudCatalog('app-templates', providerId)
          .catch(() => apiService.cloudAppTemplates('linux').catch(() => ({ data: [] }))),
      ])
      setImages(img.data || [])
      setRegions(reg.data || [])
      const types = (typ.data || []) as VpsServerType[]
      setSizes(types.length ? types : VPS_POPULAR_FALLBACK)
      setAppTemplates((apps.data || []) as AppTemplate[])
    } catch {
      setSizes(VPS_POPULAR_FALLBACK)
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [s, p, k] = await Promise.all([
        apiService.cloudListServers(),
        apiService.cloudListProviders(),
        apiService.cloudListSshKeys(),
      ])
      setRows(s.data || [])
      const sortedProviders = [...(p.data || [])].sort((a, b) => {
        const rank = (slug: string) =>
          slug === 'hetzner' ? 0 : slug === 'hostinger' ? 1 : slug === 'managed' ? 2 : 3
        return rank(String(a.slug || '')) - rank(String(b.slug || ''))
      })
      setProviders(sortedProviders)
      setSshKeys(k.data || [])
      if (sortedProviders[0]) {
        const preferred =
          sortedProviders.find((x) => x.slug === 'hetzner') || sortedProviders[0]
        const pid = catalogProviderId || preferred.id
        await loadCatalog(pid)
      } else {
        try {
          const pub = await apiService.cloudPublicCatalog()
          setSizes(pub.data?.serverTypes || VPS_POPULAR_FALLBACK)
        } catch {
          setSizes(VPS_POPULAR_FALLBACK)
        }
      }
    } catch (e: any) {
      setError(e.message || 'Yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [catalogProviderId, loadCatalog])

  useEffect(() => {
    load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!menuFor) return
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuFor(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuFor(null)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuFor])

  const act = async (id: string, action: 'reboot' | 'power-on' | 'power-off' | 'delete') => {
    setError('')
    setNotice('')
    setBusyId(`${id}:${action}`)
    try {
      if (action === 'delete') {
        if (!window.confirm('Sunucu silinsin mi?')) return
        await apiService.cloudDeleteServer(id)
        setNotice('Silme kuyruğa alındı — Activity’de izleyin')
      } else if (action === 'reboot') {
        await apiService.cloudRebootServer(id)
        setNotice('Reboot kuyruğa alındı')
      } else if (action === 'power-on') {
        await apiService.cloudPowerOnServer(id)
        setNotice('Power on kuyruğa alındı')
      } else {
        await apiService.cloudPowerOffServer(id)
        setNotice('Power off kuyruğa alındı')
      }
      await load()
    } catch (err: any) {
      setError(err.message || 'İşlem başarısız')
    } finally {
      setBusyId('')
    }
  }

  const openMenu = (id: string, el: HTMLElement) => {
    if (menuFor === id) {
      setMenuFor(null)
      setMenuPos(null)
      return
    }
    const rect = el.getBoundingClientRect()
    const width = 208
    const left = Math.min(
      Math.max(8, rect.right - width),
      window.innerWidth - width - 8
    )
    const top = Math.min(rect.bottom + 4, window.innerHeight - 280)
    setMenuPos({ top, left })
    setMenuFor(id)
  }

  const advancedAct = async (id: string, action: string) => {
    setMenuFor(null)
    setMenuPos(null)
    setError('')
    setNotice('')
    try {
      let body: Record<string, unknown> = {}
      if (action === 'resize') {
        const serverType = window.prompt(
          'Yeni sunucu tipi (örn. cx33). Not: Hetzner çoğu resize için sunucunun kapalı olmasını ister.',
          'cx33'
        )
        if (!serverType) return
        body = { serverType }
      } else if (action === 'rebuild') {
        const image = window.prompt(
          'Image (örn. ubuntu-22.04). UYARI: disk silinir.',
          'ubuntu-22.04'
        )
        if (!image) return
        if (!window.confirm(`OS yeniden kurulsun mu?\n${image}`)) return
        body = { image }
      } else if (action === 'rename') {
        const name = window.prompt('Yeni ad')
        if (!name) return
        body = { name }
      } else if (action === 'attach_iso') {
        const iso = window.prompt('ISO adı veya id (Hetzner katalog)')
        if (!iso) return
        body = { iso }
      } else if (action === 'change_protection') {
        const mode = window.prompt(
          'Silme/rebuild koruması: on veya off',
          'on'
        )
        if (!mode) return
        const on = /^on|1|true|aç/i.test(mode.trim())
        body = { delete: on, rebuild: on }
      } else if (action === 'labels') {
        const raw = window.prompt(
          'Etiketler JSON veya key=value (örn. env=prod)',
          'managed_by=dbstorages'
        )
        if (!raw) return
        let labels: Record<string, string> = {}
        try {
          if (raw.trim().startsWith('{')) labels = JSON.parse(raw)
          else {
            for (const part of raw.split(',')) {
              const [k, ...rest] = part.split('=')
              if (k?.trim()) labels[k.trim()] = rest.join('=').trim() || '1'
            }
          }
        } catch {
          setError('Etiket formatı geçersiz')
          return
        }
        body = { labels }
      } else if (action === 'metrics') {
        try {
          await apiService.cloudServerAction(id, 'metrics', {})
        } catch (err: any) {
          setError(
            err.message ||
              'Metrik grafikleri yakında (Hetzner API chart vermiyor — sahte grafik yok)'
          )
        }
        return
      } else if (action === 'request_console' || action === 'console') {
        window.location.assign(`/cloud/servers/${id}`)
        return
      } else if (action === 'reset') {
        if (!window.confirm('Hard reset yapılsın mı?')) return
      }

      setBusyId(`${id}:${action}`)
      const res = await apiService.cloudServerAction(id, action, body)
      const opId =
        (res as any).operationId ||
        (res as any).operation?.id ||
        (res as any).data?.operation?.id
      setNotice(
        opId
          ? `«${action}» kuyruğa alındı (${String(opId).slice(0, 10)}…) — Activity`
          : `«${action}» gönderildi`
      )
      await load()
    } catch (err: any) {
      setError(err.message || 'İşlem başarısız')
    } finally {
      setBusyId('')
    }
  }

  const runningCount = rows.filter((r) =>
    ['running', 'active', 'online'].includes(String(r.status || '').toLowerCase())
  ).length

  const catalogPreview = useMemo(() => {
    const popular = sizes.filter((s) => s.popular).slice(0, 4)
    return popular.length ? popular : sizes.slice(0, 4)
  }, [sizes])

  const windowsImageCount = images.filter((i) => {
    const f = `${i.osFamily || ''} ${i.osFlavor || ''} ${i.name || ''}`.toLowerCase()
    return f.includes('windows')
  }).length

  return (
    <div className="space-y-4">
      <CloudPageHeader
        title={t('cloud.servers.title')}
        description={`${t('cloud.servers.desc')}${fxHint ? ` ${fxHint}` : ''}`}
        onRefresh={load}
        refreshing={loading}
        actions={
          <button type="button" onClick={() => setShowForm(true)} className={cloudBtnPrimary}>
            <Plus className="h-3.5 w-3.5" /> {t('cloud.servers.create')}
          </button>
        }
      />

      <CloudError message={error} />
      {notice && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}{' '}
          <Link to="/cloud/activity" className="font-semibold underline">
            {t('cloud.servers.activity')}
          </Link>
        </p>
      )}

      {loading ? (
        <CloudLoading />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className={cloudPanelClass}>
            {!rows.length ? (
              <CloudEmptyState
                icon={<Server className="h-6 w-6" />}
                title={t('cloud.servers.empty')}
                description={t('cloud.servers.emptyHint')}
                action={
                  <button type="button" onClick={() => setShowForm(true)} className={cloudBtnPrimary}>
                    <Plus className="h-3.5 w-3.5" /> {t('cloud.servers.create')}
                  </button>
                }
              />
            ) : (
              <div className={cloudTableWrap + ' border-0'}>
                <table className="w-full text-left text-sm">
                  <thead className={cloudThead}>
                    <tr>
                      <th className={cloudTh}>{t('cloud.servers.colName')}</th>
                      <th className={cloudTh}>{t('cloud.servers.colStatus')}</th>
                      <th className={cloudTh}>{t('cloud.servers.colType')}</th>
                      <th className={cloudTh}>{t('cloud.servers.colPrice')}</th>
                      <th className={cloudTh}>{t('cloud.servers.colIp')}</th>
                      <th className={cloudTh}>{t('cloud.servers.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-slate-900">
                    {rows.map((r) => {
                      const win = /windows/i.test(
                        `${r.image || ''} ${(r.metadata as any)?.osFamily || ''} ${r.labels?.os_family || ''}`
                      )
                      const meta = serverMeta(r)
                      const cur = (r.currency || 'EUR').toUpperCase()
                      return (
                        <tr key={r.id} className={cloudTr}>
                          <td className={`${cloudTd} font-medium text-slate-900 dark:text-slate-100`}>
                            <Link
                              to={`/cloud/servers/${r.id}`}
                              className="hover:text-blue-700 hover:underline dark:hover:text-red-500"
                            >
                              {r.name}
                            </Link>
                            {win ? (
                              <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                                Win
                              </span>
                            ) : (
                              <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Linux
                              </span>
                            )}
                          </td>
                          <td className={cloudTd}>
                            <CloudStatusPill status={r.status} />
                          </td>
                          <td className={`${cloudTd} text-xs text-slate-500 dark:text-slate-400`}>
                            <span className="font-mono text-[11px] uppercase text-slate-700 dark:text-slate-200">
                              {r.server_type || '—'}
                            </span>
                            <span className="mt-0.5 block">
                              {meta.cores
                                ? `${meta.cores} vCPU · ${meta.memoryGb} GB · ${meta.diskGb} GB NVMe`
                                : `${r.image || '—'} · ${r.location || '—'}`}
                            </span>
                            {meta.weeklyBackups && (
                              <span className="mt-0.5 block text-[10px] text-emerald-700 dark:text-emerald-400">
                                Ücretsiz haftalık yedek
                              </span>
                            )}
                          </td>
                          <td className={`${cloudTd} text-xs text-slate-600 dark:text-slate-300`}>
                            {r.price_retail != null ? (
                              <>
                                <span className="font-medium">
                                  {formatAmount(Number(r.price_retail), cur)}/ay
                                </span>
                                {meta.priceYearlyUsd != null ? (
                                  <span className="mt-0.5 block text-[10px] text-slate-400">
                                    ${meta.priceYearlyUsd}/yıl
                                  </span>
                                ) : r.cost_provider != null ? (
                                  <span className="mt-0.5 block text-[10px] text-slate-400">
                                    maliyet {formatAmount(Number(r.cost_provider), cur)}
                                  </span>
                                ) : null}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className={`${cloudTd} font-mono text-xs`}>{r.ipv4 || '—'}</td>
                          <td className={cloudTd}>
                            <div className="relative flex flex-wrap items-center gap-0.5">
                              <Link
                                to={`/cloud/servers/${r.id}`}
                                title="Detay / Konsol"
                                className="rounded px-1.5 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 dark:text-red-500 dark:hover:bg-red-600/10"
                              >
                                Detay
                              </Link>
                              <button
                                type="button"
                                title="Reboot"
                                disabled={Boolean(busyId)}
                                onClick={() => act(r.id, 'reboot')}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                              >
                                {busyId === `${r.id}:reboot` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                title="Power on"
                                disabled={Boolean(busyId)}
                                onClick={() => act(r.id, 'power-on')}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Power off"
                                disabled={Boolean(busyId)}
                                onClick={() => act(r.id, 'power-off')}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                              >
                                <PowerOff className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete"
                                disabled={Boolean(busyId)}
                                onClick={() => act(r.id, 'delete')}
                                className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40 dark:hover:bg-red-950"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Gelişmiş"
                                disabled={Boolean(busyId)}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openMenu(r.id, e.currentTarget)
                                }}
                              >
                                {busyId.startsWith(`${r.id}:`) &&
                                !['reboot', 'power-on', 'power-off', 'delete'].some((a) =>
                                  busyId.endsWith(`:${a}`)
                                ) ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <aside className="space-y-3">
            <div className={`${cloudPanelClass} p-4`}>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t('cloud.servers.summary')}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {rows.length}
                  </p>
                  <p className="text-[11px] text-slate-500">{t('cloud.servers.total')}</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-red-500">
                    {runningCount}
                  </p>
                  <p className="text-[11px] text-slate-500">{t('cloud.servers.running')}</p>
                </div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
                <p>
                  {t('cloud.servers.providerCount')}:{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {providers.length}
                  </span>
                </p>
                <p className="mt-1">
                  {t('cloud.servers.windowsImages')}:{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {windowsImageCount}
                  </span>
                </p>
              </div>
            </div>

            <div className={`${cloudPanelClass} p-4`}>
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-blue-700 dark:text-red-500" />
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('cloud.servers.catalog')}
                </p>
              </div>
              <ul className="mt-3 space-y-2">
                {catalogPreview.map((s) => (
                  <li
                    key={s.id || s.name}
                    className="flex items-baseline justify-between gap-2 text-xs"
                  >
                    <span className="font-mono font-medium uppercase text-slate-800 dark:text-slate-100">
                      {(s.description || s.name).toUpperCase()}
                    </span>
                    <span className="shrink-0 font-semibold text-blue-800 dark:text-red-500">
                      {formatAmount(s.priceRetailMonthly, 'EUR')}
                    </span>
                  </li>
                ))}
                {!catalogPreview.length && (
                  <li className="text-xs text-slate-400">{t('common.loading')}</li>
                )}
              </ul>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className={`${cloudBtnGhost} mt-3 w-full`}
              >
                {t('cloud.servers.openWizard')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {menuFor && menuPos && (
        <div
          ref={menuRef}
          className="fixed z-50 max-h-72 w-52 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900"
          style={{ top: menuPos.top, left: menuPos.left }}
        >
          {ADVANCED_ACTION_KEYS.map(([a, labelKey]) => (
            <button
              key={a}
              type="button"
              className="block w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                void advancedAct(menuFor, a)
              }}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      )}

      <CloudProvisionWizard
        open={showForm}
        onClose={() => {
          setShowForm(false)
          load()
        }}
        providers={providers}
        sshKeys={sshKeys}
        images={images}
        regions={regions}
        sizes={sizes}
        appTemplates={appTemplates}
        initialProviderId={catalogProviderId || providers[0]?.id}
        onProviderChange={(pid) => loadCatalog(pid)}
        onCreated={() => load()}
      />
    </div>
  )
}

export default CloudServersPage
