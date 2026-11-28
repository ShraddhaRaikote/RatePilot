import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideBell, LucideCalendarDays, LucideInfo, LucideDynamicIcon } from '@lucide/angular';
import { DialogModule } from 'primeng/dialog';
import { catchError, forkJoin, map, of, startWith, switchMap, timer } from 'rxjs';
import { PaymentChartComponent } from '../payment-chart.component';
import { dateAfter, Goal, otherCurrency, RatePilotService } from '../ratepilot.service';
import { amountLabel, benefitFrom, formatVariableAmount, inr, todayAmount, todayLabel, trackerInsight, variableAmount } from '../tracker-format';
import { TransferDirectionComponent } from '../transfer-direction.component';

@Component({
  selector: 'app-tracker-detail',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, FormsModule, DialogModule, LucideDynamicIcon, TransferDirectionComponent, PaymentChartComponent],
  template: `
    <a class="back-link" routerLink="/goals"><svg [lucideIcon]="back" [size]="17" /> My Trackers</a>
    @if (goal(); as tracker) {
      <div class="page-heading detail-heading">
        <div><app-transfer-direction [currency]="tracker.funding_currency" /><h1>{{ tracker.name }}</h1>
          @if (tracker.deadline) { <p><svg [lucideIcon]="calendar" [size]="16" /> Pay by {{ tracker.deadline | date:'d MMMM y' }}</p> }
          @if (tracker.archived) { <p>Archived tracker</p> }
        </div>
        <div class="button-row">
          <button class="secondary" type="button" (click)="openAlert(tracker)" [disabled]="tracker.archived"><svg [lucideIcon]="bell" [size]="17" />{{ tracker.rateAlert ? 'Manage Rate Alert' : 'Set Rate Alert' }}</button>
          <a class="primary" routerLink="/providers" [queryParams]="{ tracker: tracker.id }">Compare Transfer Providers</a>
        </div>
      </div>

      <div class="outlook-grid">
        <section class="panel detail-estimate">
          <p class="eyebrow">{{ todayLabel(tracker) }}</p>
          <strong class="big-amount">{{ plan()?.data ? inr(todayAmount(tracker, plan()!.data!)) : '—' }}</strong>
          <p>{{ amountLabel(tracker) }} <strong>{{ tracker.amount | currency:amountCurrency(tracker) }}</strong></p>
          @if (plan()?.error) { <p role="status">{{ plan()?.error }}</p> }
          <small>{{ service.rate()?.demo_mode ? 'Demo' : 'Reference rate' }} estimate before provider fees</small>
          @if (tracker.provider) {
            @if (preferredQuote(); as quote) {
              <p>{{ tracker.provider }} simulation <strong>{{ formatVariableAmount(tracker, tracker.transfer_intent === 'fixed_recipient' ? quote.total_sender_cost : quote.recipient_amount) }}</strong>
                {{ tracker.transfer_intent === 'fixed_recipient' ? 'to pay' : 'received' }}
              </p>
            } @else {
              <p>Preferred provider <strong>{{ tracker.provider }}</strong></p>
            }
          }
        </section>
        <section class="panel timing-panel">
          <h2>Is it a good time to pay?</h2>
          <p>{{ timing(tracker) }}</p>
          @if (tracker.target_rate) {
            <p class="timing-note">
              @if (targetBenefit(); as value) {
                @if (value > 0) { At your target, {{ tracker.transfer_intent === 'fixed_recipient' ? 'you could spend' : 'the recipient could get' }} <strong>{{ formatVariableAmount(tracker, value) }} {{ tracker.transfer_intent === 'fixed_recipient' ? 'less' : 'more' }}</strong>. }
                @else { Today’s estimate is already better than your target. }
              } @else if (targetBenefit() === 0) { Today’s estimate matches your target. }
              @else { Your target is ₹{{ tracker.target_rate | number:'1.2-6' }} per £1. }
            </p>
          }
        </section>
      </div>

      <section class="panel chart-panel">
        <div class="section-head">
          <div><h2>Payment outlook</h2><p>{{ history()?.source || 'GBP/INR history' }} and simulated forecast</p></div>
          <div class="tabs range" aria-label="Historical range">
            @for (range of ranges; track range.days) {
              <button type="button" [attr.aria-pressed]="days() === range.days" (click)="days.set(range.days)">{{ range.label }}</button>
            }
          </div>
        </div>
        @if (history(); as history) {
          @if (history.observations.length) { <app-payment-chart [history]="history.observations" [demo]="history.demo_mode" [forecast]="forecast()?.data ?? null" /> }
          @else { <p role="status">Exchange-rate history is unavailable.</p> }
        } @else { <p role="status">Loading exchange-rate history…</p> }
        @if (forecast()?.data; as outlook) {
          <div class="forecast-summary">
            <div>
              <h3>What might happen if you wait?</h3>
              @if (waiting(); as result) {
                <p>After {{ horizon() }} {{ outlook.demo_mode ? 'day' : 'weekday' }}{{ horizon() === 1 ? '' : 's' }} from the latest observation, the simulated range for this payment is
                  <strong>{{ formatVariableAmount(tracker, result.low) }} to {{ formatVariableAmount(tracker, result.high) }}</strong> {{ tracker.transfer_intent === 'fixed_recipient' ? 'to send' : 'received' }}.
                </p>
                <p>Compared with today, the favourable end is {{ difference(result.best, tracker) }} and the unfavourable end is {{ difference(result.worst, tracker) }}.</p>
              }
              <small>Rates can move outside this range. Projected dates skip weekends for published rates and are approximate around holidays.</small>
            </div>
            @if (outlook.target_hit_probability !== null) {
              <div class="target-chance"><strong>{{ outlook.target_hit_probability | number:'1.0-1' }}%</strong><span>of simulated paths reach your target over the forecast period</span></div>
            }
          </div>
        } @else if (forecast()?.error) { <p role="status">{{ forecast()?.error }}</p> }
        @else if (!horizon()) { <p>There are no forecast steps before this payment deadline.</p> }
        @else { <p role="status">Loading simulated outlook…</p> }
      </section>

      <div class="detail-disclosures">
        <details class="panel disclosure" (toggle)="simulationOpen.set($any($event.target).open)">
          <summary>Try a different exchange rate</summary>
          <label class="field">
            <span>Simulated exchange rate</span>
            <span class="scenario-rate">
              @if (simulatedRate(); as rate) {
                <strong>₹{{ rate | number:'1.2-5' }} per £1</strong>
                <small>{{ movement() > 0 ? '+' : '' }}{{ movement() }}% vs reference rate</small>
              } @else {
                <small>Reference rate unavailable</small>
              }
            </span>
            <input type="range" min="-5" max="5" step="0.1" [disabled]="simulatedRate() === null"
              [attr.aria-valuetext]="simulatedRate() === null ? 'Reference rate unavailable' : (simulatedRate() | number:'1.2-5') + ' rupees per pound'"
              [ngModel]="movement()" (ngModelChange)="movement.set($event)">
          </label>
          @if (simulation()?.data; as estimate) {
            <p>{{ tracker.transfer_intent === 'fixed_recipient' ? 'Estimated cost' : 'Recipient would get' }} <strong>{{ formatVariableAmount(tracker, variableAmount(tracker, estimate)) }}</strong></p>
            @if (tracker.budget) { <p>{{ estimate.budget_status }}</p> }
          } @else if (simulatedRate() !== null) { <p role="status">{{ simulation()?.error ?? 'Calculating…' }}</p> }
        </details>
        <details class="panel disclosure" (toggle)="methodOpen.set($any($event.target).open)">
          <summary>How we calculate this</summary>
          <p>The reference rate is expressed as Indian rupees for £1. {{ tracker.funding_currency === 'INR' ? 'A lower rate favours an India-to-UK payment.' : 'A higher rate favours a UK-to-India payment.' }} Estimates use the amount and direction you entered. Provider quotes may include fees and markups.</p>
          @if (forecast()?.data; as outlook) {
            <p>{{ outlook.assumptions }}</p>
            <p>The simulated range spans the 10th to 90th percentile. The model used {{ outlook.data_coverage }}. Annualised volatility in those inputs was {{ outlook.historical_volatility * 100 | number:'1.1-2' }}%.</p>
          }
          <p>{{ modelPerformance() }}</p>
          @if (tracker.baseline_rate) { <p>Rate you planned for ₹{{ tracker.baseline_rate | number:'1.2-6' }} per £1.</p> }
          @if (tracker.notes) { <p><strong>Your notes</strong> {{ tracker.notes }}</p> }
        </details>
      </div>

      <p-dialog header="Rate alert" [modal]="true" [draggable]="false" [(visible)]="alertOpen" styleClass="tracker-dialog" appendTo="body">
        <p>Get an in-app alert when the reference rate goes {{ tracker.funding_currency === 'INR' ? 'down to' : 'up to' }} the rate you choose.</p>
        <p class="subtle">Alerts are checked when RatePilot opens or refreshes. @if (!service.settings().inAppAlerts) { Enable notifications in <a routerLink="/settings" (click)="alertOpen = false">Settings</a> to receive them. }</p>
        <form #form="ngForm" (ngSubmit)="saveAlert(form, tracker)">
          <label class="field">Rate you’re hoping for (₹ per £1)<input name="target" type="number" min="0.000001" step="any" required [(ngModel)]="alertTarget"></label>
          <div class="modal-actions">
            @if (tracker.rateAlert) { <button class="secondary" type="button" (click)="turnOffAlert(tracker)">Turn off alert</button> }
            <button class="secondary" type="button" (click)="alertOpen = false">Cancel</button>
            <button class="primary" type="submit" [disabled]="form.invalid">Save Rate Alert</button>
          </div>
        </form>
      </p-dialog>
    } @else if (!service.cloudLoading() && !service.cloudError()) {
      <section class="panel empty-state"><h1>Tracker unavailable</h1><p>It may have been deleted or saved in another browser.</p></section>
    }
  `,
})
export class TrackerDetailComponent {
  readonly service = inject(RatePilotService);
  private readonly route = inject(ActivatedRoute);
  private readonly id = toSignal(this.route.paramMap.pipe(map(params => params.get('id'))));
  readonly goal = computed(() => this.service.goals().find(goal => goal.id === this.id()));
  readonly todayAmount = todayAmount;
  readonly todayLabel = todayLabel;
  readonly amountLabel = amountLabel;
  readonly inr = inr;
  readonly variableAmount = variableAmount;
  readonly formatVariableAmount = formatVariableAmount;
  readonly back = LucideArrowLeft;
  readonly bell = LucideBell;
  readonly calendar = LucideCalendarDays;
  readonly info = LucideInfo;
  readonly days = signal(30);
  readonly movement = signal(0);
  readonly simulatedRate = computed(() => {
    const rate = this.service.rate()?.rate;
    return rate === undefined ? null : rate * (1 + this.movement() / 100);
  });
  readonly simulationOpen = signal(false);
  readonly methodOpen = signal(false);
  readonly ranges = [{ label: '7D', days: 7 }, { label: '30D', days: 30 }, { label: '90D', days: 90 }, { label: '1Y', days: 365 }];
  alertOpen = false;
  alertTarget: number | null = null;

  readonly horizon = computed(() => {
    const deadline = this.goal()?.deadline;
    if (!deadline) return 14;
    if (deadline <= dateAfter(0)) return 0;
    const rate = this.service.rate();
    const from = new Date(rate?.observation_date ?? dateAfter(0));
    const until = Date.parse(deadline);
    let days = 0;
    while (from.getTime() < until && days < 14) {
      from.setUTCDate(from.getUTCDate() + 1);
      if (rate?.demo_mode || ![0, 6].includes(from.getUTCDay())) days++;
    }
    return days;
  });
  private readonly request = computed(() => ({ goal: this.goal(), version: this.service.refreshVersion() }));
  readonly preferredQuote = toSignal(toObservable(this.request).pipe(switchMap(({ goal }) =>
    goal ? this.service.providerQuote(goal).pipe(startWith(null)) : of(null),
  )));
  readonly plan = toSignal(toObservable(this.request).pipe(switchMap(({ goal }) => goal
    ? this.service.plan(goal).pipe(map(data => ({ data, error: '' })), catchError(() => of({ data: null, error: 'Today’s estimate is unavailable.' })), startWith(null))
    : of(null))));
  private readonly historyRequest = computed(() => ({ days: this.days(), version: this.service.refreshVersion() }));
  readonly history = toSignal(toObservable(this.historyRequest).pipe(switchMap(({ days }) =>
    this.service.history(days).pipe(catchError(() => of({ observations: [], demo_mode: false, source: '', stale: false })), startWith(null)),
  )));
  private readonly forecastRequest = computed(() => ({ ...this.request(), horizon: this.horizon() }));
  readonly forecast = toSignal(toObservable(this.forecastRequest).pipe(switchMap(({ goal, horizon }) => goal && horizon
    ? this.service.forecast(horizon, goal.target_rate, goal.funding_currency === 'INR' ? 'at_or_below' : 'at_or_above')
      .pipe(map(data => ({ data, error: '' })), catchError(() => of({ data: null, error: 'The simulated outlook is unavailable.' })), startWith(null))
    : of(null))));
  private readonly targetRequest = computed(() => ({ goal: this.goal(), current: this.plan()?.data }));
  readonly targetBenefit = toSignal(toObservable(this.targetRequest).pipe(switchMap(({ goal, current }) => goal?.target_rate && current
    ? this.service.calculate(goal, goal.target_rate).pipe(map(target => benefitFrom(goal, current, target)), catchError(() => of(null)), startWith(null))
    : of(null))));
  private readonly waitingRequest = computed(() => ({ ...this.targetRequest(), forecast: this.forecast()?.data }));
  readonly waiting = toSignal(toObservable(this.waitingRequest).pipe(switchMap(({ goal, current, forecast }) => {
    const lowRate = forecast?.low.at(-1);
    const highRate = forecast?.high.at(-1);
    if (!goal || !current || !lowRate || !highRate) return of(null);
    return forkJoin([this.service.calculate(goal, lowRate), this.service.calculate(goal, highRate)]).pipe(
      map(([lowPlan, highPlan]) => {
        const amounts = [variableAmount(goal, lowPlan), variableAmount(goal, highPlan)];
        const benefits = [benefitFrom(goal, current, lowPlan), benefitFrom(goal, current, highPlan)];
        return { low: Math.min(...amounts), high: Math.max(...amounts), best: Math.max(...benefits), worst: Math.min(...benefits) };
      }), catchError(() => of(null)), startWith(null),
    );
  })));
  private readonly scenarioRequest = computed(() => ({ goal: this.goal(), open: this.simulationOpen(), rate: this.simulatedRate() }));
  readonly simulation = toSignal(toObservable(this.scenarioRequest).pipe(switchMap(({ goal, open, rate }) =>
    goal && open && rate !== null
      ? timer(120).pipe(
          switchMap(() => this.service.calculate(goal, rate)),
          map(data => ({ data, error: '' })),
          catchError(() => of({ data: null, error: 'Scenario unavailable.' })),
          startWith(null),
        )
      : of(null),
  )));
  readonly modelPerformance = toSignal(toObservable(this.methodOpen).pipe(switchMap(open => open
    ? this.service.modelPerformance().pipe(map(result => result.message), catchError(() => of('Model performance is unavailable.')))
    : of(''))));

  amountCurrency(goal: Goal) { return goal.transfer_intent === 'fixed_sender' ? goal.funding_currency : otherCurrency(goal.funding_currency); }

  timing(goal: Goal): string {
    const plan = this.plan()?.data;
    const rate = this.service.rate()?.rate;
    const insight = trackerInsight(goal, rate, plan);
    if (!plan) return 'We’re checking what this payment might cost today.';
    if (goal.deadline && plan.days_until_deadline <= 3) return insight;
    if (!goal.target_rate && !goal.budget) return 'Start with the simulations, then check actual prices with your provider. Waiting could help or hurt, depending on how the rate moves.';
    return insight + ' Check actual prices with your provider before deciding when to pay.';
  }

  difference(value: number, goal: Goal): string {
    if (Math.abs(value) < .005) return 'about the same';
    const more = goal.transfer_intent === 'fixed_recipient' ? value < 0 : value > 0;
    return `${formatVariableAmount(goal, Math.abs(value))} ${more ? 'more' : 'less'}`;
  }

  openAlert(goal: Goal): void { this.alertTarget = goal.target_rate; this.alertOpen = true; }
  turnOffAlert(goal: Goal): void { this.service.saveGoal({ ...goal, rateAlert: false, alertMatched: false }); this.alertOpen = false; }
  saveAlert(form: NgForm, goal: Goal): void {
    if (form.invalid || !this.alertTarget) return;
    const rate = this.service.rate()?.rate;
    this.service.saveGoal({ ...goal, target_rate: this.alertTarget, rateAlert: true, alertMatched: goal.rateAlert && goal.target_rate === this.alertTarget && goal.alertMatched });
    if (rate) this.service.checkRateAlerts(rate);
    this.alertOpen = false;
  }
}
