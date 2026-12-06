function TierList({
  tiers,
  totalTiers,
  search,
  statusFilter,
  sortBy,
  onSearchChange,
  onStatusFilterChange,
  onSortChange,
  onEdit,
  onDelete,
}) {
  return (
    <section className="panel tiers-panel">
      <div className="panel-heading">
        <div>
          <h2>Уровни программы</h2>
          <p>Порог считается по накопленным расходам участника</p>
        </div>
        <span className="count-badge">{totalTiers} уровней</span>
      </div>

      <div className="toolbar">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            aria-label="Поиск уровня"
            placeholder="Поиск уровня"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
        <label className="select-field">
          <span className="visually-hidden">Фильтр по статусу</span>
          <select
            value={statusFilter}
            onChange={(event) => onStatusFilterChange(event.target.value)}
          >
            <option value="all">Все статусы</option>
            <option value="active">Активные</option>
            <option value="inactive">Неактивные</option>
          </select>
        </label>
        <label className="select-field">
          <span className="visually-hidden">Сортировка уровней</span>
          <select
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value)}
          >
            <option value="threshold">По порогу</option>
            <option value="cashback">По кешбэку</option>
          </select>
        </label>
      </div>

      {tiers.length > 0 ? (
        <div className="tier-list">
          {tiers.map((tier) => (
            <article className="tier-row" key={tier.id}>
              <div className={`tier-mark ${tier.name.toLowerCase()}`}>
                {tier.name.slice(0, 1).toLocaleUpperCase('ru')}
              </div>
              <div className="tier-info">
                <strong>{tier.name}</strong>
                <span>
                  Порог: {tier.minSpend.toLocaleString('ru-RU')} BYN
                </span>
              </div>
              <div className="tier-reward">
                <strong>{tier.cashbackRate}%</strong>
                <span>баллами с покупки</span>
              </div>
              <div className="tier-extra">
                <span>Оплата баллами: до {tier.maxRedemptionPercent}%</span>
              </div>
              <span
                className={`status-badge ${tier.active ? 'status-active' : 'status-inactive'}`}
              >
                <span className="status-dot" />
                {tier.active ? 'Активен' : 'Выключен'}
              </span>
              <div className="row-actions">
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => onEdit(tier)}
                  aria-label={`Редактировать уровень ${tier.name}`}
                  title="Редактировать"
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="icon-button delete-button"
                  onClick={() => onDelete(tier.id)}
                  aria-label={`Удалить уровень ${tier.name}`}
                  title="Удалить"
                >
                  ×
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <strong>Уровни не найдены</strong>
          <p>Измените параметры поиска или фильтра.</p>
        </div>
      )}
      <div className="list-footer">
        Показано: <strong>{tiers.length}</strong> из{' '}
        <strong>{totalTiers}</strong>
      </div>
    </section>
  )
}

export default TierList
