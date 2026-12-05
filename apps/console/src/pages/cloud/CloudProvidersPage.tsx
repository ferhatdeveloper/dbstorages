import React, { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus, CloudCog } from 'lucide-react'
import { useLocale } from '@graphcore/shared'
import { apiService } from '../../services/api'
import {
  CloudEmptyState,
  CloudError,
  CloudLoading,
  CloudPageHeader,
  CloudSlideOver,
  CloudStatusPill,
  cloudBtnGhost,
  cloudBtnPrimary,
  cloudFieldClass,
  cloudPanelClass,
  cloudTableWrap,
  cloudTd,
  cloudTh,
  cloudThead,
  cloudTr,
} from './cloudUi'

type Provider = {
  id: string
  name: string
  slug: string
  status: string
  hasApiKey?: boolean
  config?: {
    baseUrl?: string
    endpoint?: string
    defaultRegion?: string
    region?: string
    envFallback?: string
    hasEnvToken?: boolean
    seeded?: boolean
  }
  created_at?: string
}

const CloudProvidersPage: React.FC = () => {
  const { t } = useLocale()
  const [rows, setRows] = useState<Provider[]>([])
  const [slugs, setSlugs] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('managed')
  const [endpoint, setEndpoint] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [awsAccessKeyId, setAwsAccessKeyId] = useState('')
  const [awsRegion, setAwsRegion] = useState('eu-central-1')
  const [saving, setSaving] = useState(false)

  const AWS_REGIONS = [
    'eu-central-1',
    'eu-west-1',
    'us-east-1',
    'us-west-2',
    'ap-southeast-1',
  ]

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [p, s] = await Promise.all([
        apiService.cloudListProviders(),
        apiService.cloudSlugs(),
      ])
      setRows(p.data || [])
      setSlugs(s.data || [])
      if (s.data?.length && !s.data.includes(slug)) setSlug(s.data[0])
    } catch (e: any) {
      setError(e.message || 'Yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      let config: Record<string, string> | undefined
      let keyPayload: string | undefined

      if (slug === 'aws') {
        const region = (awsRegion || endpoint || 'eu-central-1').trim()
        config = { defaultRegion: region }
        if (awsAccessKeyId.trim() && apiKey.trim()) {
          keyPayload = JSON.stringify({
            accessKeyId: awsAccessKeyId.trim(),
            secretAccessKey: apiKey.trim(),
          })
        } else if (apiKey.trim()) {
          keyPayload = apiKey.trim()
        }
      } else {
        config = endpoint.trim() ? { baseUrl: endpoint.trim() } : undefined
        keyPayload = apiKey || undefined
      }

      await apiService.cloudCreateProvider({
        name,
        slug,
        apiKey: keyPayload,
        config,
      })
      setName('')
      setApiKey('')
      setEndpoint('')
      setAwsAccessKeyId('')
      setAwsRegion('eu-central-1')
      setShowForm(false)
      await load()
    } catch (err: any) {
      setError(err.message || 'Kayıt başarısız')
    } finally {
      setSaving(false)
    }
  }

  const endpointOf = (r: Provider) => {
    const cfg = r.config as { defaultRegion?: string; region?: string } | undefined
    if (String(r.slug).toLowerCase() === 'aws') {
      return cfg?.defaultRegion || cfg?.region || 'eu-central-1'
    }
    return r.config?.baseUrl || r.config?.endpoint || '— (varsayılan)'
  }

  const keyLabel = (r: Provider) => {
    if (r.hasApiKey) return '•••••••• (kayıtlı)'
    if (r.config?.hasEnvToken) return `env: ${r.config.envFallback || 'OK'}`
    if (r.config?.envFallback) return `${r.config.envFallback} yok`
    return 'yok'
  }

  const needsToken = rows.filter(
    (r) =>
      ['hetzner', 'hostinger', 'aws'].includes(String(r.slug || '').toLowerCase()) &&
      !r.hasApiKey &&
      !r.config?.hasEnvToken
  )

  return (
    <div className="space-y-4">
      <CloudPageHeader
        title={t('cloud.providers.title')}
        description={t('cloud.providers.desc')}
        onRefresh={load}
        refreshing={loading}
        actions={
          <button type="button" onClick={() => setShowForm(true)} className={cloudBtnPrimary}>
            <Plus className="h-3.5 w-3.5" /> {t('cloud.providers.add')}
          </button>
        }
      />

      <CloudError message={error} />

      {needsToken.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          API anahtarı eksik:{' '}
          {needsToken.map((r) => r.name).join(', ')}. Providers formundan key ekleyin veya Dokploy
          Environment’a{' '}
          <span className="font-mono">
            {needsToken.map((r) => r.config?.envFallback || 'API_TOKEN').join(' / ')}
          </span>{' '}
          yazıp Redeploy edin. Hostinger katalog/provision token olmadan boş kalır.
        </div>
      )}

      {loading ? (
        <CloudLoading />
      ) : (
        <div className={cloudPanelClass}>
          {!rows.length ? (
            <CloudEmptyState
              icon={<CloudCog className="h-6 w-6" />}
              title={t('cloud.providers.empty')}
              description={t('cloud.providers.emptyHint')}
              action={
                <button type="button" onClick={() => setShowForm(true)} className={cloudBtnPrimary}>
                  <Plus className="h-3.5 w-3.5" /> Provider ekle
                </button>
              }
            />
          ) : (
            <div className={`${cloudTableWrap} border-0`}>
              <table className="w-full text-left text-sm">
                <thead className={cloudThead}>
                  <tr>
                    <th className={cloudTh}>Ad</th>
                    <th className={cloudTh}>Slug</th>
                    <th className={cloudTh}>Endpoint</th>
                    <th className={cloudTh}>API Key</th>
                    <th className={cloudTh}>Durum</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900">
                  {rows.map((r) => (
                    <tr key={r.id} className={cloudTr}>
                      <td className={`${cloudTd} font-medium`}>{r.name}</td>
                      <td className={`${cloudTd} font-mono text-xs`}>{r.slug}</td>
                      <td className={`${cloudTd} max-w-[14rem] truncate font-mono text-xs`}>
                        {endpointOf(r)}
                      </td>
                      <td className={`${cloudTd} font-mono text-xs`}>{keyLabel(r)}</td>
                      <td className={cloudTd}>
                        <CloudStatusPill status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <CloudSlideOver
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Provider ekle"
        subtitle="Slug, endpoint ve API key"
        footer={
          <div className="flex justify-between gap-2">
            <button type="button" onClick={() => setShowForm(false)} className={cloudBtnGhost}>
              İptal
            </button>
            <button
              type="submit"
              form="cloud-provider-form"
              disabled={saving}
              className={cloudBtnPrimary}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Kaydet'}
            </button>
          </div>
        }
      >
        <form id="cloud-provider-form" onSubmit={create} className="space-y-3">
          <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
            Ad
            <input
              className={cloudFieldClass}
              placeholder="ör. Prod Cloud"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
            Slug
            <select
              className={cloudFieldClass}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            >
              {(slugs.length ? slugs : ['managed', 'hetzner', 'hostinger', 'aws']).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          {slug === 'hostinger' && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
              Hostinger API token (hPanel → API). Endpoint boş bırakın. Oluşturma Hostinger
              hesabınızdan ücret alır; Windows şablonu yok.
            </p>
          )}
          {slug === 'aws' && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
              {t('cloud.providers.awsHint')}
            </p>
          )}
          {slug === 'aws' ? (
            <>
              <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
                Default region
                <select
                  className={cloudFieldClass}
                  value={awsRegion}
                  onChange={(e) => setAwsRegion(e.target.value)}
                >
                  {AWS_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
                Access Key ID
                <input
                  className={`${cloudFieldClass} font-mono`}
                  placeholder="AKIA…"
                  autoComplete="off"
                  value={awsAccessKeyId}
                  onChange={(e) => setAwsAccessKeyId(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
                Secret Access Key
                <input
                  type="password"
                  autoComplete="off"
                  className={cloudFieldClass}
                  placeholder="•••••••• (şifreli saklanır; boş = env varsayılanı)"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
                Endpoint (API base URL, opsiyonel)
                <input
                  className={`${cloudFieldClass} font-mono`}
                  placeholder={
                    slug === 'hostinger'
                      ? 'https://developers.hostinger.com (varsayılan)'
                      : 'https://api.example.com/v1'
                  }
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
                API Key
                <input
                  type="password"
                  autoComplete="off"
                  className={cloudFieldClass}
                  placeholder="•••••••• (şifreli saklanır; boş = env varsayılanı)"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </label>
            </>
          )}
        </form>
      </CloudSlideOver>
    </div>
  )
}

export default CloudProvidersPage
