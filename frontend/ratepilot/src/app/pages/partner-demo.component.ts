import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { dateAfter, Goal, RatePilotService } from '../ratepilot.service';
import { inr } from '../tracker-format';
import { TransferDirectionComponent } from '../transfer-direction.component';

@Component({
  selector: 'app-partner-demo',
  imports: [CurrencyPipe, FormsModule, TransferDirectionComponent],
  template: `
    <div class="page-heading"><p class="eyebrow">Partner Demo</p><h1>International tuition estimate</h1><p>A preview of RatePilot’s payment assistant for university and partner websites.</p></div>
    <section class="panel narrow-panel">
      <app-transfer-direction currency="INR" />
      <form #form="ngForm" (ngSubmit)="calculate(form)">
        <div class="form-grid">
          <label class="field">Tuition amount (GBP)<input name="amount" type="number" [(ngModel)]="draft.amount" min="0.01" step="0.01" required></label>
          <label class="field">Budget (INR)<input name="budget" type="number" [(ngModel)]="draft.budget" min="0.01" step="0.01" required></label>
          <label class="field">Payment deadline<input name="deadline" type="date" [(ngModel)]="draft.deadline" required></label>
        </div>
        <button type="submit" class="primary" [disabled]="form.invalid">Calculate payment estimate</button>
      </form>
      @if (result()?.plan; as plan) {
        <div class="widget-result"><span>Estimated cost today</span><strong class="big-amount">{{ inr(plan.cost_today) }}</strong></div>
        <p>{{ submitted().amount | currency:'GBP' }} tuition · {{ plan.budget_status }} · {{ plan.days_until_deadline }} days to deadline</p>
      } @else {
        <p role="status">{{ result()?.error ?? 'Calculating payment estimate…' }}</p>
      }
      <small>Reference source {{ service.rate()?.source ?? 'unavailable' }}. Estimate excludes provider fees.</small>
    </section>
  `,
})
export class PartnerDemoComponent {
  readonly inr = inr;
  readonly service = inject(RatePilotService);
  draft: Goal = {
    id: '', name: 'Tuition estimate', category: 'Tuition', funding_currency: 'INR', transfer_intent: 'fixed_recipient',
    amount: 20800, budget: 2650000, target_rate: 125.5, deadline: dateAfter(14),
  };
  readonly submitted = signal({ ...this.draft });
  readonly result = toSignal(combineLatest([toObservable(this.submitted), toObservable(this.service.refreshVersion)]).pipe(
    switchMap(([goal]) => this.service.plan(goal).pipe(
      map(plan => ({ plan, error: null })),
      catchError(() => of({ plan: null, error: 'The payment estimate is unavailable. Try again.' })),
      startWith(null),
    )),
  ));

  calculate(form: NgForm): void {
    if (form.valid) this.submitted.set({ ...this.draft });
  }
}
