import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked, WritableSignal } from '@angular/core';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AccountService } from './account.service';

export type Intent = 'fixed_recipient' | 'fixed_sender';
export type Currency = 'GBP' | 'INR';
export const TRANSFER_PROVIDERS = ['Wise', 'Remitly', 'Revolut', 'Flywire'] as const;
export type TransferProvider = typeof TRANSFER_PROVIDERS[number];

export function otherCurrency(currency: Currency): Currency {
  return currency === 'GBP' ? 'INR' : 'GBP';
}

export interface Goal {
  provider?: TransferProvider | null;
  id: string;
  name: string;
  category: string;
  funding_currency: Currency;
  transfer_intent: Intent;
  amount: number;
  budget: number | null;
  target_rate: number | null;
  deadline: string | null;
  baseline_rate?: number | null;
  notes?: string;
  archived?: boolean;
  rateAlert?: boolean;
  alertMatched?: boolean;
}

interface Alert {
  id: string;
  title: string;
  message: string;
  created: string;
  read: boolean;
}

interface CloudGoal {
  provider?: TransferProvider | null;
  id: string;
  title: string;
  category: string;
  funding_currency: Currency;
  transfer_intent: Intent;
  amount: number;
  budget: number | null;
  baseline_rate: number | null;
  target_rate: number | null;
  deadline: string | null;
  notes: string | null;
  status: string;
  rate_alert: boolean;
  alert_matched: boolean;
}

interface Rate {
  rate: number;
  daily_change_percent: number;
  observation_date: string;
  source: string;
  demo_mode: boolean;
  stale: boolean;
}

export interface Observation {
  date: string;
  rate: number;
}

export interface RateHistory {
  observations: Observation[];
  source: string;
  demo_mode: boolean;
  stale: boolean;
}

export interface Forecast {
  median: number[];
  low: number[];
  high: number[];
  target_hit_probability: number | null;
  assumptions: string;
  historical_volatility: number;
  observation_date: string;
  demo_mode: boolean;
  data_coverage: string;
}

export interface Quote {
  provider: string;
  effective_exchange_rate: number;
  recipient_amount: number;
  total_sender_cost: number;
  transfer_fee: number;
  delivery_time: string;
  within_budget: boolean;
}

export interface Intelligence {
  cost_today: number;
  recipient_today: number;
  budget_status: string;
  days_until_deadline: number;
}

export function dateAfter(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function readSaved<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) as T : fallback;
  } catch {
    return fallback;
  }
}

@Injectable({ providedIn: 'root' })
export class RatePilotService {
  private readonly http = inject(HttpClient);
  private readonly account = inject(AccountService);
  private readonly demoGoals = [
    { id: 'tuition', name: 'University Tuition', category: 'Tuition', funding_currency: 'INR', transfer_intent: 'fixed_recipient', amount: 20800, budget: 2650000, target_rate: 125.5, deadline: dateAfter(14) },
    { id: 'rent', name: 'Accommodation Rent', category: 'Accommodation', funding_currency: 'INR', transfer_intent: 'fixed_recipient', amount: 2000, budget: 260000, target_rate: 124.8, deadline: dateAfter(5) },
    { id: 'family', name: 'Family Remittance', category: 'Family remittance', funding_currency: 'GBP', transfer_intent: 'fixed_sender', amount: 500, budget: 650, target_rate: 128, deadline: dateAfter(30) },
  ] satisfies Goal[];
  private readonly demoAlerts = [
    { id: 'target', title: 'Target opportunity', message: 'Demo alert for the tuition exchange-rate target.', created: new Date().toISOString(), read: false },
    { id: 'deadline', title: 'Deadline approaching', message: 'Demo reminder for the accommodation payment.', created: new Date().toISOString(), read: false },
  ] satisfies Alert[];
  readonly goals = signal<Goal[]>([]);
  readonly alerts = signal<Alert[]>([]);
  readonly settings = signal(readSaved('ratepilot.settings', { name: 'Aarav', inAppAlerts: true }));
  readonly initials = computed(() => this.settings().name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase());
  readonly unread = computed(() => this.alerts().filter(alert => !alert.read).length);
  readonly rate = signal<Rate | null>(null);
  readonly refreshVersion = signal(0);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly storageError = signal('');
  readonly cloudLoading = signal(false);
  readonly cloudError = signal('');
  private loadedAccount: string | null = null;
  readonly providerSync = signal(true);
  private pending: { userId: string; run: () => Promise<void> }[] = [];
  private saving = false;
  readonly unsynced = signal(0);
  readonly canEdit = signal(true);

  constructor() {
    this.refresh();
    effect(() => {
      const userId = this.account.userId();
      const demo = this.account.demo();
      untracked(() => {
        this.loadedAccount = null;
        this.providerSync.set(true);
        this.canEdit.set(!userId);
        this.unsynced.set(this.pending.filter(operation => operation.userId === userId).length);
        this.cloudError.set('');
        this.goals.set(demo && !userId ? readSaved('ratepilot.goals', this.demoGoals) : []);
        this.alerts.set(userId || demo ? readSaved(this.localKey('alerts'), userId ? [] : this.demoAlerts) : []);
        const googleName = this.account.user()?.user_metadata['full_name'];
        this.settings.set(readSaved(this.localKey('settings'), { name: typeof googleName === 'string' && googleName.trim() ? googleName : userId ? 'RatePilot user' : 'Aarav', inAppAlerts: true }));
        if (userId) void this.loadCloudGoals();
        else this.cloudLoading.set(false);
      });
    });
  }

  private localKey(kind: string): string {
    const userId = this.account.userId();
    return userId ? `ratepilot.${userId}.${kind}` : `ratepilot.${kind}`;
  }

  async loadCloudGoals(): Promise<void> {
    const userId = this.account.userId();
    const client = this.account.client;
    if (!userId || !client) return;
    this.cloudLoading.set(true);
    this.cloudError.set('');
    try {
      const columns = 'id,title,category,funding_currency,transfer_intent,amount,budget,baseline_rate,target_rate,deadline,notes,status,rate_alert,alert_matched';
      const load = (fields: string) => client.from('payment_goals').select(fields)
        .eq('user_id', userId).in('status', ['active', 'archived']).order('created_at');
      let { data, error } = await load(columns + ',provider');
      const providerAvailable = error?.code !== '42703' && error?.code !== 'PGRST204';
      if (!providerAvailable) ({ data, error } = await load(columns));
      if (error) throw error;
      if (this.account.userId() !== userId) return;
      this.providerSync.set(providerAvailable);
      const localProviders = readSaved<Record<string, TransferProvider | null>>(this.localKey('providers'), {});
      this.goals.set(((data ?? []) as unknown as CloudGoal[]).map(row => ({
        id: row.id, name: row.title, category: row.category, funding_currency: row.funding_currency,
        transfer_intent: row.transfer_intent, amount: row.amount, budget: row.budget, baseline_rate: row.baseline_rate,
        target_rate: row.target_rate, deadline: row.deadline, notes: row.notes ?? '',
        archived: row.status === 'archived', rateAlert: row.rate_alert, alertMatched: row.alert_matched,
        provider: providerAvailable ? row.provider ?? null : localProviders[row.id] ?? null,
      })));
      this.loadedAccount = userId;
      this.canEdit.set(true);
      if (this.unsynced()) void this.flushCloud();
      const rate = this.rate()?.rate;
      if (rate) this.checkRateAlerts(rate);
    } catch {
      if (this.account.userId() === userId) this.cloudError.set('Your account trackers could not be loaded.');
    } finally {
      if (this.account.userId() === userId) this.cloudLoading.set(false);
    }
  }

  retryCloud(): void {
    const userId = this.account.userId();
    if (userId && this.loadedAccount !== userId) void this.loadCloudGoals();
    else void this.flushCloud();
  }

  private async flushCloud(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    const userId = this.account.userId();
    this.cloudError.set('');
    try {
      while (userId === this.account.userId()) {
        const next = this.pending.find(operation => operation.userId === userId);
        if (!next) break;
        await next.run();
        this.pending = this.pending.filter(operation => operation !== next);
        this.unsynced.set(this.pending.filter(operation => operation.userId === this.account.userId()).length);
      }
    } catch {
      if (userId === this.account.userId()) this.cloudError.set('A tracker change has not synced. Retry before closing this page.');
    } finally {
      this.saving = false;
      if (userId !== this.account.userId()) void this.flushCloud();
    }
  }

  refresh(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.error.set('');
    this.http.get<Rate>('/api/rates/latest', { params: { pair: 'GBP/INR' } }).subscribe({
      next: rate => {
        this.rate.set(rate);
        this.checkRateAlerts(rate.rate);
        this.refreshVersion.update(version => version + 1);
        this.refreshing.set(false);
      },
      error: () => {
        this.error.set('Could not refresh the reference rate. Any rate shown is from the last successful refresh.');
        this.refreshing.set(false);
      },
    });
  }

  history(days: number) {
    return this.http.get<RateHistory>('/api/rates/history', { params: { pair: 'GBP/INR', days } });
  }

  forecast(horizon: number, target: number | null, direction = 'at_or_below') {
    return this.http.post<Forecast>('/api/forecast', {
      currency_pair: 'GBP/INR', horizon, target_rate: target, target_direction: direction,
    });
  }

  modelPerformance() {
    return this.http.get<{ message: string }>('/api/model-performance');
  }

  plan(goal: Goal, movement = 0) {
    return this.calculate(goal, undefined, movement);
  }

  calculate(goal: Goal, referenceRate?: number, movement = 0) {
    const amountCurrency = goal.transfer_intent === 'fixed_sender' ? goal.funding_currency : otherCurrency(goal.funding_currency);
    const convertRate = (rate: number) => amountCurrency === 'GBP' ? rate : 1 / rate;
    const current = referenceRate ?? this.rate()?.rate;
    const rate$ = current
      ? of(current)
      : this.http.get<Rate>('/api/rates/latest').pipe(map(rate => rate.rate));
    return rate$.pipe(switchMap(rate => this.http.post<Intelligence>('/api/payment-intelligence', {
      ...this.transfer(goal.funding_currency, goal.transfer_intent, goal.amount, goal.budget),
      target_rate: goal.target_rate ? convertRate(goal.target_rate) : null,
      baseline_rate: goal.baseline_rate ? convertRate(goal.baseline_rate) : null,
      deadline: goal.deadline ?? dateAfter(0),
      current_rate: convertRate(rate * (1 + movement / 100)),
    })));
  }

  plans(goals: Goal[]) {
    return goals.length
      ? forkJoin(goals.map(goal => this.plan(goal).pipe(catchError(() => of(null)))))
      : of([]);
  }

  quotes(currency: Currency, intent: Intent, amount: number, budget: number | null) {
    return this.http.post<{ quotes: Quote[]; disclaimer: string; source: string; observation_date: string }>('/api/provider-comparison', this.transfer(currency, intent, amount, budget));
  }

  providerQuote(goal: Goal) {
    if (!goal.provider) return of(null);
    return this.quotes(goal.funding_currency, goal.transfer_intent, goal.amount, goal.budget).pipe(
      map(result => result.quotes.find(quote => quote.provider === goal.provider) ?? null),
      catchError(() => of(null)),
    );
  }

  private transfer(currency: Currency, intent: Intent, amount: number, budget: number | null) {
    return {
      transfer_intent: intent,
      amount,
      budget,
      funding_currency: currency,
      recipient_currency: otherCurrency(currency),
    };
  }

  saveGoal(goal: Goal): void {
    const userId = this.account.userId();
    const client = this.account.client;
    if (userId && client) {
      if (this.loadedAccount !== userId) return;
      const exists = this.goals().some(item => item.id === goal.id);
      const row = {
        id: goal.id, user_id: userId, title: goal.name, category: goal.category, funding_currency: goal.funding_currency,
        recipient_currency: otherCurrency(goal.funding_currency), transfer_intent: goal.transfer_intent,
        amount: goal.amount, budget: goal.budget, baseline_rate: goal.baseline_rate ?? null,
        target_rate: goal.target_rate, deadline: goal.deadline, notes: goal.notes ?? '', status: goal.archived ? 'archived' : 'active',
        rate_alert: !!goal.rateAlert, alert_matched: !!goal.alertMatched, updated_at: new Date().toISOString(),
        ...(this.providerSync() ? { provider: goal.provider ?? null } : {}),
      };
      if (!this.providerSync()) {
        const key = this.localKey('providers');
        try {
          const selections = readSaved<Record<string, TransferProvider | null>>(key, {});
          localStorage.setItem(key, JSON.stringify({ ...selections, [goal.id]: goal.provider ?? null }));
        } catch {
          this.storageError.set('The provider selection could not be saved in this browser.');
        }
      }
      this.pending.push({ userId, run: async () => {
        const request = exists
          ? client.from('payment_goals').update(row).eq('id', goal.id).eq('user_id', userId).select('id').single()
          : client.from('payment_goals').upsert(row, { onConflict: 'id' });
        const { error } = await request;
        if (error) throw error;
      } });
    }
    if (userId) this.unsynced.update(count => count + 1);
    const goals = this.goals();
    const updated = goals.some(item => item.id === goal.id)
      ? goals.map(item => item.id === goal.id ? goal : item)
      : [...goals, goal];
    if (userId) {
      this.goals.set(updated);
      void this.flushCloud();
    } else this.save('ratepilot.goals', this.goals, updated);
  }

  removeGoal(id: string): void {
    const userId = this.account.userId();
    const client = this.account.client;
    const updated = this.goals().filter(goal => goal.id !== id);
    if (userId && client) {
      if (this.loadedAccount !== userId) return;
      this.pending.push({ userId, run: async () => {
        const { error } = await client.from('payment_goals').delete().eq('id', id).eq('user_id', userId);
        if (error) throw error;
      } });
      this.unsynced.update(count => count + 1);
      this.goals.set(updated);
      void this.flushCloud();
    } else this.save('ratepilot.goals', this.goals, updated);
  }

  markRead(id?: string): void {
    this.save(this.localKey('alerts'), this.alerts, this.alerts().map(alert =>
      !id || alert.id === id ? { ...alert, read: true } : alert));
  }

  triggerAlert(): void {
    if (!this.settings().inAppAlerts) return;
    const goal = this.goals()[0];
    const message = goal
      ? `Demo reminder for ${goal.name}${goal.deadline ? ', due ' + goal.deadline : ''}.`
      : 'Test notification from RatePilot.';
    this.save(this.localKey('alerts'), this.alerts, [
      { id: crypto.randomUUID(), title: 'Demo payment alert', message, created: new Date().toISOString(), read: false },
      ...this.alerts(),
    ]);
  }

  checkRateAlerts(rate: number): void {
    if (!this.settings().inAppAlerts || this.rate()?.stale || this.error()) return;
    for (const goal of this.goals()) {
      if (goal.archived || !goal.rateAlert || !goal.target_rate) continue;
      const matched = goal.funding_currency === 'INR' ? rate <= goal.target_rate : rate >= goal.target_rate;
      if (matched === !!goal.alertMatched) continue;
      this.saveGoal({ ...goal, alertMatched: matched });
      if (matched) {
        this.save(this.localKey('alerts'), this.alerts, [{
          id: crypto.randomUUID(), title: 'Your target was reached',
          message: `${goal.name} reached its target at ₹${rate.toFixed(2)} per £1 (${this.rate()?.source ?? 'reference rate'}).`,
          created: new Date().toISOString(), read: false,
        }, ...this.alerts()]);
      }
    }
  }

  saveSettings(settings: { name: string; inAppAlerts: boolean }): void {
    this.save(this.localKey('settings'), this.settings, settings);
  }

  private save<T>(key: string, state: WritableSignal<T>, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      this.storageError.set('');
    } catch {
      this.storageError.set('Browser storage is unavailable. Changes apply for this session only.');
    }
    state.set(value);
  }
}
