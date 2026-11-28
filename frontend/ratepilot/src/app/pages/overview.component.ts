import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideDynamicIcon, LucideFlaskConical, LucideRefreshCw } from '@lucide/angular';
import { catchError, map, of, switchMap } from 'rxjs';
import { RatePilotService } from '../ratepilot.service';
import { GoalsComponent } from './goals.component';

@Component({
  selector: 'app-overview',
  imports: [DatePipe, DecimalPipe, RouterLink, LucideDynamicIcon, GoalsComponent],
  template: `
    <section class="home-intro">
      <p class="demo-notice"><svg [lucideIcon]="flask" [size]="18" /><span><strong>{{ service.rate()?.demo_mode ? 'Demo rates.' : 'Reference rates.' }}</strong> Forecasts and provider comparisons are simulations.</span></p>
      <div class="welcome">
        <span class="avatar" aria-hidden="true">{{ service.initials() }}</span>
        <div><p>Welcome back,</p><h1>{{ service.settings().name }}</h1></div>
      </div>
      <aside class="reference-card" aria-label="GBP to INR reference rate">
        <div class="reference-head">
          <span class="rate-pair"><span class="flag uk" aria-hidden="true"></span><span class="flag" aria-hidden="true"></span> GBP to INR</span>
          <div class="rate-source"><span>{{ source() }}</span>
            @if (service.rate(); as rate) { <small>{{ rate.observation_date | date:'d MMM y' }}{{ rate.stale ? ' · Cached' : '' }}</small> }
          </div>
        </div>
        <div class="reference-body">
          <div><small>Latest published value of £1</small><strong>{{ service.rate() ? '₹' + (service.rate()?.rate | number:'1.2-2') : '—' }}</strong>
            @if (service.rate(); as rate) { <span class="rate-change">{{ rate.daily_change_percent > 0 ? '+' : '' }}{{ rate.daily_change_percent | number:'1.1-2' }}% vs previous rate</span> }
          </div>
          @if (sparkline(); as line) {
            <div class="sparkline">
              <svg viewBox="0 0 132 42" role="img" aria-label="Exchange-rate history over the past seven days"><polyline [attr.points]="line" /></svg>
            </div>
          }
        </div>
        <div class="reference-foot">
          <button type="button" class="icon-btn" aria-label="Refresh reference rate" [disabled]="service.refreshing()" (click)="service.refresh()"><svg [lucideIcon]="refresh" [size]="16" /></button>
          <a routerLink="/market" aria-label="Explore exchange rates"><svg [lucideIcon]="chevron" [size]="18" aria-hidden="true" /></a>
        </div>
      </aside>
    </section>
    <app-goals [embedded]="true" />
  `,
})
export class OverviewComponent {
  readonly service = inject(RatePilotService);
  readonly refresh = LucideRefreshCw;
  readonly chevron = LucideChevronRight;
  readonly flask = LucideFlaskConical;
  readonly source = computed(() => {
    const source = this.service.rate()?.source;
    return source ?? 'GBP/INR reference rate';
  });
  private readonly history = toSignal(toObservable(this.service.refreshVersion).pipe(switchMap(() =>
    this.service.history(7).pipe(map(result => result.observations), catchError(() => of([]))),
  )));
  readonly sparkline = computed(() => {
    const rates = this.history()?.map(point => point.rate) ?? [];
    if (rates.length < 2) return '';
    const min = Math.min(...rates);
    const span = Math.max(...rates) - min || 1;
    return rates.map((rate, index) => `${2 + index * 128 / (rates.length - 1)},${38 - (rate - min) * 34 / span}`).join(' ');
  });
}
