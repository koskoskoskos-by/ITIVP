import { useEffect, useMemo, useState } from 'react'
import { claimCustomerCard, getTiers } from './api.js'

function formatMoney(value) {
  return `${Number(value || 0).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} BYN`
}

function CustomerDashboard({ profile, token, onAccountClaimed }) {
  const account = profile.loyaltyAccount
  const [tiers, setTiers] = useState([])
  const [tiersError, setTiersError] = useState('')
  const [claimCardNumber, setClaimCardNumber] = useState('')
  const [claimPhone, setClaimPhone] = useState('')
  const [claimError, setClaimError] = useState('')
  const [isClaimingCard, setIsClaimingCard] = useState(false)

  useEffect(() => {
    let active = true
    getTiers()
      .then((result) => {
        if (active) setTiers(result.filter((tier) => tier.active))
      })
      .catch((requestError) => {
        if (active) setTiersError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [])

  const nextTier = useMemo(() => {
    if (!account) return null
    return tiers
      .filter((tier) => tier.minSpend > (account.totalSpend || 0))
      .sort((first, second) => first.minSpend - second.minSpend)[0] || null
  }, [account, tiers])

  async function claimCard(event) {
    event.preventDefault()
    setClaimError('')
    setIsClaimingCard(true)
    try {
      const customer = await claimCustomerCard({
        cardNumber: claimCardNumber.trim(),
        phone: claimPhone.trim(),
      }, token)
      onAccountClaimed(customer)
    } catch (error) {
      setClaimError(error.message)
    } finally {
      setIsClaimingCard(false)
    }
  }

  if (!account) {
    return (
      <section className="panel customer-dashboard-panel">
        <div className="empty-state customer-no-card">
          <strong>Карта пока не привязана</strong>
          <p>Введите номер существующей карты и телефон, указанный при её создании.</p>
        </div>
        <form className="admin-form customer-claim-form" onSubmit={claimCard}>
          <label htmlFor="claim-card-number">Номер карты</label>
          <input
            id="claim-card-number"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength="4"
            value={claimCardNumber}
            onChange={(event) => setClaimCardNumber(event.target.value)}
            required
          />
          <label htmlFor="claim-card-phone">Телефон карты (+375…)</label>
          <input
            id="claim-card-phone"
            type="tel"
            value={claimPhone}
            onChange={(event) => setClaimPhone(event.target.value)}
            required
          />
          {claimError && <p className="form-error" role="alert">{claimError}</p>}
          <button className="primary-button" type="submit" disabled={isClaimingCard}>
            {isClaimingCard ? 'Проверяем…' : 'Зарегистрировать карту'}
          </button>
        </form>
      </section>
    )
  }

  const manualTransactions = (account.bonusTransactions || [])
    .filter((transaction) => !/^(Оплата по чеку|Начисление за чек)/.test(transaction.note || ''))
  const history = [
    ...(account.purchaseHistory || []).map((purchase) => ({
      ...purchase,
      type: 'purchase',
    })),
    ...manualTransactions.map((transaction) => ({
      ...transaction,
      type: transaction.kind,
    })),
  ].sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt))

  return (
    <div className="customer-dashboard">
      <section className="panel customer-card-panel">
        <div className="panel-heading">
          <div>
            <h2>Моя карта</h2>
            <p>Персональные данные и текущие условия участия</p>
          </div>
          <span className="customer-tier-pill">{account.tier}</span>
        </div>
        <div className="customer-card-grid">
          <article className="customer-metric">
            <span>Номер карты</span>
            <strong>{account.cardNumber}</strong>
          </article>
          <article className="customer-metric">
            <span>Бонусный баланс</span>
            <strong>{account.bonusBalance} баллов</strong>
          </article>
          <article className="customer-metric">
            <span>Накопленные расходы</span>
            <strong>{formatMoney(account.totalSpend)}</strong>
          </article>
          <article className="customer-metric">
            <span>Телефон</span>
            <strong>{account.phone}</strong>
          </article>
        </div>
        {nextTier && (
          <p className="next-tier-hint">
            До уровня {nextTier.name} осталось {formatMoney(nextTier.minSpend - (account.totalSpend || 0))}.
          </p>
        )}
        {tiersError && <p className="customer-search-error" role="alert">{tiersError}</p>}
      </section>

      <section className="panel customer-history-panel">
        <div className="panel-heading">
          <div>
            <h2>История операций</h2>
            <p>Покупки и изменения бонусного баланса</p>
          </div>
          <span className="count-badge">{history.length} операций</span>
        </div>
        {history.length === 0 ? (
          <div className="empty-state">
            <strong>Пока нет операций</strong>
            <p>После первой покупки здесь появится история начислений и списаний.</p>
          </div>
        ) : (
          <div className="transaction-list">
            {history.map((item) => (
              <article className="transaction-row" key={`${item.type}-${item._id || item.receiptId}`}>
                <div className="transaction-main">
                  <strong>
                    {item.type === 'purchase' ? 'Покупка' : item.type === 'add' ? 'Начисление' : 'Списание'}
                  </strong>
                  <span>
                    {item.type === 'purchase'
                      ? `${formatMoney(item.amount)} · ${item.tier}`
                      : item.note || 'Операция по карте'}
                  </span>
                </div>
                <div className="transaction-amount">
                  {item.type === 'purchase' ? (
                    <>
                      <strong>+{item.bonusesEarned} / −{item.bonusesSpent}</strong>
                      <span>баллов</span>
                    </>
                  ) : (
                    <>
                      <strong className={item.type === 'add' ? 'amount-positive' : 'amount-negative'}>
                        {item.type === 'add' ? '+' : '−'}{item.amount}
                      </strong>
                      <span>баллов</span>
                    </>
                  )}
                </div>
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleString('ru-RU')}
                </time>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel redeem-panel">
        <div className="panel-heading">
          <div>
            <h2>Использование бонусов</h2>
            <p>Попросите сотрудника применить бонусы при оплате покупки. Лимит зависит от вашего уровня.</p>
          </div>
        </div>
        <p className="customer-search-status">
          Баллы списываются вместе с покупкой, чтобы соблюсти лимит процента оплаты по программе.
        </p>
      </section>
    </div>
  )
}

export default CustomerDashboard
