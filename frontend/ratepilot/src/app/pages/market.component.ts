import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { PaymentChartComponent } from '../payment-chart.component';
import { RatePilotService } from '../ratepilot.service';

@Component({
  selector: 'app-market',
  imports: [DecimalPipe, FormsModule, RouterLink, PaymentChartComponent],
  template: `
    <a class="back-link" routerLink="/">Home</a>
    <div class="page-heading"><h1>Exchange rates</h1><p>Explore how many Indian rupees £1 could buy at the published reference rate.</p></div>
    <section class="panel chart-panel">
      <div class="section-head">
        <div><h2>GBP / INR</h2><p>{{ history()?.source || 'Reference rate history' }}</p></div>
        <div class="tabs range" aria-label="Historical range">
          @for (range of ranges; track range.days) {
            <button type="button" [attr.aria-pressed]="days() === range.days" (click)="days.set(range.days)">{{ range.label }}</button>
          }
        </div>
      </div>
      @if (history(); as history) {
        @if (history.observations.length) { <app-payment-chart [history]="history.observations" [demo]="history.demo_mode" [forecast]="forecast()?.data ?? null" /> }
        @else { <p role="status">Rate history is unavailable.</p> }
      } @else { <p role="status">Loading rate history…</p> }
      <details class="disclosure" (toggle)="open.set($any($event.target).open)">
        <summary>Explore a simulated forecast</summary>
        <div class="form-grid">
          <label class="field">Look ahead<select [ngModel]="horizon()" (ngModelChange)="horizon.set($event)">
            <option [ngValue]="7">7 {{ history()?.demo_mode ? 'days' : 'weekdays' }}</option><option [ngValue]="14">14 {{ history()?.demo_mode ? 'days' : 'weekdays' }}</option>
          </select></label>
          <label class="field">Rate you’re hoping for (₹ per £1)<input type="number" min="0.000001" step="any" [ngModel]="target()" (ngModelChange)="target.set($event)"></label>
          <label class="field">Your payment direction<select [ngModel]="direction()" (ngModelChange)="direction.set($event)">
            <option value="at_or_below">India to UK</option><option value="at_or_above">UK to India</option>
          </select></label>
        </div>
        @if (forecast()?.data; as outlook) {
          <p>After {{ horizon() }} {{ outlook.demo_mode ? 'days' : 'weekdays' }} from the latest observation, the simulated range is <strong>₹{{ outlook.low.at(-1) | number:'1.2-2' }} to ₹{{ outlook.high.at(-1) | number:'1.2-2' }}</strong> per £1.</p>
          @if (outlook.target_hit_probability !== null) { <p>{{ outlook.target_hit_probability | number:'1.0-2' }}% of simulated paths reach the selected rate.</p> }
        } @else { <p role="status">{{ forecast()?.error ?? 'Loading simulated outlook…' }}</p> }
        <p>See <a routerLink="/goals">My Trackers</a> for forecasts and rate simulations in payment amounts.</p>
      </details>
    </section>
  `,
})
export class MarketComponent {
  private readonly service = inject(RatePilotService);
  readonly days = signal(30);
  readonly horizon = signal(14);
  readonly target = signal<number | null>(null);
  readonly direction = signal('at_or_below');
  readonly open = signal(false);
  readonly ranges = [{ label: '7D', days: 7 }, { label: '30D', days: 30 }, { label: '90D', days: 90 }, { label: '1Y', days: 365 }];
  private readonly historyRequest = computed(() => ({ days: this.days(), version: this.service.refreshVersion() }));
  readonly history = toSignal(toObservable(this.historyRequest).pipe(switchMap(({ days }) =>
    this.service.history(days).pipe(catchError(() => of({ observations: [], demo_mode: false, source: '', stale: false })), startWith(null)),
  )));
  private readonly request = computed(() => ({
    open: this.open(), horizon: this.horizon(), target: this.target(), direction: this.direction(), version: this.service.refreshVersion(),
  }));
  readonly forecast = toSignal(toObservable(this.request).pipe(switchMap(({ open, horizon, target, direction }) => {
    if (!open) return of(null);
    if (target !== null && target <= 0) return of({ data: null, error: 'Enter a rate above zero.' });
    return this.service.forecast(horizon, target, direction).pipe(
      map(data => ({ data, error: '' })), catchError(() => of({ data: null, error: 'The simulated outlook is unavailable.' })), startWith(null),
    );
  })));
}
