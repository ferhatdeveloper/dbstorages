import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Cpu,
  Database,
  HardDrive,
  MemoryStick,
  Plug,
  Table2,
} from 'lucide-react'
import { apiService, useCurrency, useLocale } from '@graphcore/shared'
import MarketingShell from '../components/MarketingShell'
import { cartPath } from '../lib/cartPlans'
import {
  FALLBACK_DB_PLANS,
  mergeDbPlansFromApi,
  dbPlanDisplayAmount,
  type DbPlan,
} from '../data/plans'

function ramLabel(plan: DbPlan) {
  if (plan.ramMb >= 1024) return `${plan.ramMb / 1024} GB`
  return `${plan.ramMb} MB`
}

const DatabasePage: React.FC = () => {
  const { t } = useLocale()
  const { formatCents, fxHint } = useCurrency()
  const [plans, setPlans] = useState<DbPlan[]>(FALLBACK_DB_PLANS)
  const [billingInterval, setBillingInterval] = useState<'month' | 'year'>(
    'month'
  )

  useEffect(() => {
    apiService
      .getPackages()
      .then((res) => {
        if (res.data?.length) {
          setPlans(mergeDbPlansFromApi(res.data as DbPlan[]))
        }
      })
      .catch(() => {
        /* keep fallback */
      })
  }, [])

  return (
    <MarketingShell active="database">
      <section className="hz-hero hz-db-hero">
        <div className="hz-hero-inner">
          <div className="hz-hero-copy">
            <span className="hz-pill">{t('web.db.pill')}</span>
            <h1>{t('web.db.heroTitle')}</h1>
            <p>{t('web.db.heroBody')}</p>
            <div className="hz-vps-hero-actions">
              <a href="#db-plans" className="hz-btn-ghost">
                {t('web.db.seePlans')}
                <ArrowRight size={18} />
              </a>
              <Link
                to={cartPath({ plan: 'starter', interval: 'month' })}
                className="hz-btn-solid hz-btn-on-hero"
              >
                {t('web.db.startStarter')}
              </Link>
            </div>
          </div>
          <div className="hz-hero-art hz-vps-hero-art" aria-hidden>
            <div className="hz-vps-spec-preview hz-db-spec-preview">
              <div>
                <span>Studio</span>
                <strong>SQL</strong>
              </div>
              <div>
                <span>Editor</span>
                <strong>Table</strong>
              </div>
              <div>
                <span>API</span>
                <strong>REST</strong>
              </div>
              <div>
                <span>Starter</span>
                <strong>$150/yıl</strong>
              </div>
            </div>
          </div>
        </div>
        <div className="hz-hero-cut" aria-hidden />
      </section>

      <main>
        <section className="hz-vps-trust" aria-label={t('web.home.benefitsAria')}>
          <div>
            <Check size={16} />
            <span>{t('web.db.trust1')}</span>
          </div>
          <div>
            <Check size={16} />
            <span>{t('web.db.trust2')}</span>
          </div>
          <div>
            <Check size={16} />
            <span>{t('web.db.trust3')}</span>
          </div>
          <div>
            <Check size={16} />
            <span>{t('web.db.trust4')}</span>
          </div>
        </section>

        <section id="db-plans" className="hz-section hz-db-section">
          <h2 className="hz-section-title">{t('web.db.plansTitle')}</h2>
          <p className="hz-section-lead">
            {t('web.db.plansLead')}
          </p>
          {fxHint ? <p className="pricing-fx-hint hz-db-fx">{fxHint}</p> : null}

          <div
            className="hz-db-interval"
            role="group"
            aria-label={t('web.db.month')}
          >
            <button
              type="button"
              className={billingInterval === 'month' ? 'is-active' : undefined}
              onClick={() => setBillingInterval('month')}
            >
              {t('web.db.month')}
            </button>
            <button
              type="button"
              className={billingInterval === 'year' ? 'is-active' : undefined}
              onClick={() => setBillingInterval('year')}
            >
              {t('web.db.year')}
            </button>
          </div>

          <div className="hz-db-cards">
            {plans.map((plan) => {
              const amount = dbPlanDisplayAmount(plan, billingInterval)
              const isTrial = plan.priceCents === 0
              return (
                <article
                  key={plan.id}
                  className={`hz-db-card${plan.highlight ? ' is-featured' : ''}`}
                >
                  {plan.highlight ? (
                    <span className="hz-vps-badge">{t('web.db.popular')}</span>
                  ) : null}
                  {isTrial ? (
                    <span className="hz-db-trial-tag">Trial</span>
                  ) : null}

                  <h3>{plan.name}</h3>
                  <p className="hz-db-card-desc">{plan.description}</p>

                  <p className="hz-db-card-price">
                    {isTrial
                      ? '15 gün ücretsiz'
                      : formatCents(amount, plan.currency || 'usd', {
                          maximumFractionDigits: 0,
                          minimumFractionDigits: 0,
                        })}
                    {!isTrial && (
                      <span>
                        /{billingInterval === 'year' ? 'yıl' : 'ay'}
                      </span>
                    )}
                  </p>

                  <dl className="hz-db-metrics">
                    <div>
                      <Cpu size={15} aria-hidden />
                      <dt>vCPU</dt>
                      <dd>{plan.vcpu}</dd>
                    </div>
                    <div>
                      <MemoryStick size={15} aria-hidden />
                      <dt>RAM</dt>
                      <dd>{ramLabel(plan)}</dd>
                    </div>
                    <div>
                      <HardDrive size={15} aria-hidden />
                      <dt>DB disk</dt>
                      <dd>{plan.diskGb} GB</dd>
                    </div>
                    <div>
                      <Database size={15} aria-hidden />
                      <dt>Storage</dt>
                      <dd>
                        {plan.storageGb != null ? `${plan.storageGb} GB` : '—'}
                      </dd>
                    </div>
                    <div className="hz-db-metric-wide">
                      <Plug size={15} aria-hidden />
                      <dt>Bağlantı</dt>
                      <dd>{plan.connections}</dd>
                    </div>
                  </dl>

                  <Link
                    to={cartPath({ plan: plan.id, interval: isTrial ? 'month' : billingInterval })}
                    className="hz-btn-solid hz-vps-card-cta"
                  >
                    {t('web.db.addCart')}
                    <ArrowRight size={16} />
                  </Link>
                </article>
              )
            })}
          </div>

          <div className="hz-vps-table-wrap hz-db-table-wrap">
            <table className="hz-vps-table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th>vCPU</th>
                  <th>RAM</th>
                  <th>Disk</th>
                  <th>Storage</th>
                  <th>Bağlantı</th>
                  <th>Fiyat</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => {
                  const amount = dbPlanDisplayAmount(plan, billingInterval)
                  const isTrial = plan.priceCents === 0
                  return (
                    <tr key={`row-${plan.id}`}>
                      <td>
                        <strong>{plan.name}</strong>
                        {plan.highlight ? (
                          <span className="hz-muted-line">Önerilen</span>
                        ) : null}
                      </td>
                      <td>{plan.vcpu}</td>
                      <td>{ramLabel(plan)}</td>
                      <td>{plan.diskGb} GB</td>
                      <td>
                        {plan.storageGb != null
                          ? `${plan.storageGb} GB`
                          : '—'}
                      </td>
                      <td>{plan.connections}</td>
                      <td className="hz-td-price">
                        {isTrial
                          ? 'Ücretsiz'
                          : formatCents(amount, plan.currency || 'usd', {
                              maximumFractionDigits: 0,
                              minimumFractionDigits: 0,
                            })}
                        {!isTrial && (
                          <span>
                            /{billingInterval === 'year' ? 'yıl' : 'ay'}
                          </span>
                        )}
                      </td>
                      <td>
                        <Link
                          to={cartPath({ plan: plan.id, interval: isTrial ? 'month' : billingInterval })}
                          className="hz-vps-row-cta"
                        >
                          Sepete
                          <ArrowRight size={14} />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="hz-db-features">
          <div className="hz-db-features-inner">
            <article>
              <Table2 size={22} />
              <h3>Table Editor</h3>
              <p>Şema ve satırları panelden düzenleyin — SQL zorunlu değil.</p>
            </article>
            <article>
              <Database size={22} />
              <h3>SQL Studio</h3>
              <p>Sorguları çalıştırın, sonuçları inceleyin, kaydedin.</p>
            </article>
            <article>
              <Plug size={22} />
              <h3>REST API</h3>
              <p>Instance açılır açılmaz connection string ve API erişimi.</p>
            </article>
          </div>
        </section>

        <section className="hz-cta-band">
          <h2>Database’inizi birkaç adımda açın</h2>
          <p>
            Paketi sepete ekleyin, ödemeyi sepette tamamlayın — connection string
            hazır. Panelden Table Editor ve SQL Studio ile yönetin.
          </p>
          <Link
            to={cartPath({ plan: 'starter', interval: 'month' })}
            className="hz-btn-solid"
          >
            Starter’ı sepete ekle
            <ArrowRight size={18} />
          </Link>
        </section>
      </main>
    </MarketingShell>
  )
}

export default DatabasePage
