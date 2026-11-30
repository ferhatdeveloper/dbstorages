import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronRight } from 'lucide-react'
import { apiService, useCurrency, useLocale } from '@graphcore/shared'
import MarketingShell from '../components/MarketingShell'
import { useCart } from '../context/CartContext'
import { cartPath } from '../lib/cartPlans'
import { localDomainSuggest } from '../lib/domainSuggestLocal'

type DomainRow = {
  name: string
  tld: string
  available: boolean
  priceUsdCents: number
  priceTryCents: number
}

const LandingPage: React.FC = () => {
  const { t } = useLocale()
  const { addItem } = useCart()
  const { formatCents, currency } = useCurrency()
  const navigate = useNavigate()
  const [domainQ, setDomainQ] = useState('')
  const [domainRows, setDomainRows] = useState<DomainRow[]>([])
  const [domainBusy, setDomainBusy] = useState(false)
  const [domainError, setDomainError] = useState('')
  const [domainToast, setDomainToast] = useState('')

  const benefits = useMemo(
    () => [
      {
        title: t('web.home.b1Title'),
        sub: t('web.home.b1Sub'),
        href: '/database',
      },
      {
        title: t('web.home.b2Title'),
        sub: t('web.home.b2Sub'),
        href: '/domains',
      },
      {
        title: t('web.home.b3Title'),
        sub: t('web.home.b3Sub'),
        href: '/cloud',
      },
      {
        title: t('web.home.b4Title'),
        sub: t('web.home.b4Sub'),
        href: '/register',
      },
    ],
    [t]
  )

  const priceFor = (row: DomainRow) =>
    String(currency || '').toUpperCase() === 'TRY'
      ? row.priceTryCents
      : row.priceUsdCents

  const searchDomain = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!domainQ.trim()) return
    setDomainBusy(true)
    setDomainError('')
    setDomainToast('')
    try {
      const res = await apiService.domainSuggest(domainQ.trim())
      const list = res.data?.results || []
      if (list.length) setDomainRows(list)
      else if (res.data?.error) {
        setDomainError(res.data.error)
        setDomainRows([])
      } else setDomainRows(localDomainSuggest(domainQ.trim()) as DomainRow[])
    } catch {
      const fallback = localDomainSuggest(domainQ.trim()) as DomainRow[]
      setDomainRows(fallback)
      if (!fallback.length) setDomainError(t('web.home.searchFailed'))
    } finally {
      setDomainBusy(false)
    }
  }

  const addDomain = (row: DomainRow) => {
    if (!row.available) return
    const fqdn = String(row.name || '').trim().toLowerCase()
    if (!fqdn) return
    const tryMode = String(currency || '').toUpperCase() === 'TRY'
    addItem({
      type: 'domain',
      id: fqdn,
      name: fqdn,
      priceCents: priceFor(row),
      currency: tryMode ? 'try' : 'usd',
      years: 1,
      meta: { tld: row.tld },
    })
    setDomainToast(t('web.home.addedCart', { name: fqdn }))
    navigate('/cart')
  }

  return (
    <MarketingShell active="home">
      <main>
        <section className="hz-hero">
          <div className="hz-hero-inner">
            <div className="hz-hero-copy">
              <p className="hz-brand-hero" aria-label="dbstorages">
                <span className="hz-brand-hero-db">db</span>
                <span className="hz-brand-hero-rest">storages</span>
              </p>
              <h1>{t('web.home.heroTitle')}</h1>
              <p>{t('web.home.heroBody')}</p>
              <Link
                to={cartPath({ plan: 'starter', interval: 'month' })}
                className="hz-btn-ghost"
              >
                {t('web.home.addPlan')}
                <ArrowRight size={18} />
              </Link>
            </div>
            <div className="hz-hero-art" aria-hidden>
              <div className="hz-cloud hz-cloud-a" />
              <div className="hz-cloud hz-cloud-b" />
              <div className="hz-rack">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
          <div className="hz-hero-cut" aria-hidden />
        </section>

        <section className="hz-domain-bridge" aria-label={t('web.home.findDomain')}>
          <div className="hz-domain-card">
            <div className="hz-domain-card-head">
              <h2>{t('web.home.findDomain')}</h2>
              <Link to="/domains" className="hz-domain-more">
                {t('web.home.allTlds')}
                <ChevronRight size={16} />
              </Link>
            </div>
            <form className="hz-domain-form" onSubmit={searchDomain}>
              <input
                type="search"
                value={domainQ}
                onChange={(e) => setDomainQ(e.target.value)}
                placeholder={t('web.home.domainPh')}
                aria-label={t('web.home.domainAria')}
              />
              <button
                type="submit"
                className="hz-domain-submit"
                disabled={domainBusy || !domainQ.trim()}
              >
                {domainBusy ? '…' : t('web.home.search')}
              </button>
            </form>
            {domainError && <p className="hz-domain-msg is-err">{domainError}</p>}
            {domainToast && (
              <p className="hz-domain-msg is-ok">
                {domainToast} — <Link to="/cart">{t('web.home.goCart')}</Link>
              </p>
            )}
            {domainRows.length > 0 && (
              <ul className="hz-domain-list">
                {domainRows.slice(0, 5).map((row) => (
                  <li key={row.name}>
                    <div className="hz-domain-list-name">
                      <strong>{row.name}</strong>
                      <span className={row.available ? 'is-ok' : 'is-taken'}>
                        {row.available
                          ? t('web.home.available')
                          : t('web.home.taken')}
                      </span>
                    </div>
                    <div className="hz-domain-list-actions">
                      <span className="hz-domain-price">
                        {formatCents(
                          priceFor(row),
                          String(currency).toUpperCase() === 'TRY' ? 'try' : 'usd',
                          {
                            maximumFractionDigits: 0,
                            minimumFractionDigits: 0,
                          }
                        )}
                        <small>{t('web.home.perYear')}</small>
                      </span>
                      <button
                        type="button"
                        className="hz-domain-add"
                        disabled={!row.available}
                        onClick={() => addDomain(row)}
                      >
                        {t('web.home.addToCart')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="hz-benefits" aria-label={t('web.home.benefitsAria')}>
          {benefits.map((b) => (
            <Link key={b.href} to={b.href} className="hz-benefit">
              <Check size={18} />
              <div>
                <strong>{b.title}</strong>
                <span>{b.sub}</span>
              </div>
              <ChevronRight size={16} />
            </Link>
          ))}
        </section>

        <section className="hz-dual-band">
          <div className="hz-dual-inner">
            <article>
              <h2>{t('web.home.cloudTitle')}</h2>
              <p>{t('web.home.cloudBody')}</p>
              <Link to="/cloud" className="hz-link-arrow">
                {t('web.home.cloudCta')}
                <ChevronRight size={16} />
              </Link>
            </article>
            <article>
              <h2>{t('web.home.dbTitle')}</h2>
              <p>{t('web.home.dbBody')}</p>
              <Link to="/database" className="hz-link-arrow">
                {t('web.home.dbCta')}
                <ChevronRight size={16} />
              </Link>
            </article>
          </div>
        </section>

        <section id="ops" className="hz-ops">
          <div className="hz-ops-grid">
            <div>
              <h3>{t('web.home.locTitle')}</h3>
              <p>{t('web.home.locBody')}</p>
            </div>
            <div>
              <h3>{t('web.home.uptimeTitle')}</h3>
              <p>{t('web.home.uptimeBody')}</p>
            </div>
            <div>
              <h3>{t('web.home.backupTitle')}</h3>
              <p>{t('web.home.backupBody')}</p>
            </div>
          </div>
        </section>

        <section className="hz-cta-band">
          <h2>{t('web.home.ctaTitle')}</h2>
          <p>{t('web.home.ctaBody')}</p>
          <div className="hz-cta-band-actions">
            <Link
              to={cartPath({ plan: 'starter', interval: 'month' })}
              className="hz-btn-solid"
            >
              {t('web.home.ctaDb')}
              <ArrowRight size={18} />
            </Link>
            <Link
              to="/cloud"
              className="hz-btn-ghost"
              style={{ marginLeft: '0.75rem' }}
            >
              {t('web.home.ctaVps')}
            </Link>
          </div>
        </section>
      </main>
    </MarketingShell>
  )
}

export default LandingPage
