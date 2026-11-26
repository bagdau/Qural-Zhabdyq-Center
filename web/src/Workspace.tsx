import type { Asset } from './api';
import type { Plan } from './Planning';
import { useI18n } from './i18n';
import './workspace.css';

type WorkspaceRole = 'teacher' | 'employee' | 'specialist';
type Props = {
  role: WorkspaceRole;
  name: string;
  assets: Asset[];
  plans: Plan[];
  onOpenPassport: (id: string) => void;
  onOpenScanner: () => void;
  onOpenPlanning: () => void;
  onOpenJournal: () => void;
};

export function Workspace({ role, name, assets, plans, onOpenPassport, onOpenScanner, onOpenPlanning, onOpenJournal }: Props) {
  const { t, locale } = useI18n();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const active = plans.filter(plan => plan.status === 'planned');
  const overdue = active.filter(plan => plan.dueDate.slice(0, 10) < todayKey).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcoming = active.filter(plan => plan.dueDate.slice(0, 10) >= todayKey).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const needsRepair = assets.filter(asset => asset.status === 'Жөндеу қажет');
  const focusPlans = (role === 'specialist' ? [...overdue, ...upcoming] : [...upcoming, ...overdue]).slice(0, 5);
  const focusAssets = role === 'specialist' ? needsRepair.slice(0, 4) : [];
  const assetNames = new Map(assets.map(asset => [asset.id, asset.name]));
  const dueLabel = (iso: string) => {
    const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(year, month - 1, day));
  };
  return <section className="page workspace-page"><div className="workspace-hero"><div><span className="eyebrow">{t('workspace.role.' + role)}</span><h1>{t('workspace.greeting', { name })}</h1><p>{t('workspace.lead.' + role)}</p></div><span className="workspace-hero-mark" aria-hidden="true">✦</span></div>
    <div className="workspace-metrics" aria-label={t('workspace.overview')}><article><span>{t('workspace.upcoming')}</span><strong>{upcoming.length}</strong></article><article className={overdue.length ? 'attention' : ''}><span>{t('workspace.overdue')}</span><strong>{overdue.length}</strong></article><article><span>{t('workspace.repair')}</span><strong>{needsRepair.length}</strong></article></div>
    <div className="workspace-grid"><section className="panel workspace-focus"><div className="workspace-section-head"><div><h2>{t(role === 'specialist' ? 'workspace.prioritySpecialist' : 'workspace.priority')}</h2><p className="muted">{t('workspace.sharedPlans')}</p></div><button type="button" className="ghost" onClick={onOpenPlanning}>{t('workspace.allPlans')}</button></div>
      {focusPlans.length ? <div className="workspace-plan-list">{focusPlans.map(plan => <article className="workspace-plan" key={plan.id}><span className={`workspace-status-dot${plan.dueDate.slice(0, 10) < todayKey ? ' overdue' : ''}`}/><div><strong>{plan.title}</strong><span>{assetNames.get(plan.assetId) || plan.assetId} · {plan.assetId}</span></div><time dateTime={plan.dueDate.slice(0, 10)}>{dueLabel(plan.dueDate)}</time><button type="button" className="ghost" onClick={() => onOpenPassport(plan.assetId)}>{t('workspace.open')}</button></article>)}</div> : <p className="workspace-empty">{t('workspace.noPlans')}</p>}</section>
      <aside className="workspace-actions"><section className="panel"><h2>{t('workspace.quickActions')}</h2><div className="workspace-action-list">{role !== 'employee' && <button type="button" className="primary" onClick={onOpenScanner}>{t('workspace.scan')}</button>}<button type="button" className="secondary" onClick={onOpenPlanning}>{t('workspace.calendar')}</button><button type="button" className="secondary" onClick={onOpenJournal}>{t('workspace.journal')}</button></div><p className="muted">{t(role === 'employee' ? 'workspace.readOnly' : 'workspace.recordHint')}</p></section>
      {role === 'specialist' && <section className="panel workspace-repairs"><h2>{t('workspace.repairTitle')}</h2>{focusAssets.length ? focusAssets.map(asset => <button type="button" key={asset.id} onClick={() => onOpenPassport(asset.id)}><span><strong>{asset.name}</strong><small>{asset.id} · {asset.room}</small></span><span aria-hidden="true">›</span></button>) : <p className="muted">{t('workspace.noRepair')}</p>}</section>}</aside></div>
  </section>;
}
