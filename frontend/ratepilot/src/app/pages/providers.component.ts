import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { Currency, Intent, otherCurrency, RatePilotService } from '../ratepilot.service';
import { TransferDirectionComponent } from '../transfer-direction.component';

interface Comparison { currency: Currency; intent: Intent; amount: number; budget: number | null }

@Component({
  selector: 'app-providers',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink, TransferDirectionComponent],
  template: `
    @if (trackerId()) { <a class="back-link" [routerLink]="['/goals', trackerId()]">Back to Payment Outlook</a> }
    <div class="page-heading"><h1>Compare Transfers</h1><p>Compare simulated costs based on the published reference rate and illustrative provider fees.</p></div>
    <div class="comparison-layout">
      <section class="panel comparison-form">
        <h2>Your transfer</h2>
        <form #form="ngForm" (ngSubmit)="compare(form)">
          <fieldset class="direction-field"><legend>Where is the money going?</legend>
            <div class="direction-choices">
              @for (currency of currencies; track currency) {
                <label [class.chosen]="draft.currency === currency">
                  <input type="radio" name="funding" [value]="currency" [ngModel]="draft.currency" (ngModelChange)="changeDirection($event)">
                  <app-transfer-direction [currency]="currency" />
                </label>
              }
            </div>
          </fieldset>
          <label class="field">Amount type<select name="intent" [(ngModel)]="draft.intent">
            <option value="fixed_sender">I want to send a set amount</option><option value="fixed_recipient">Recipient needs a set amount</option>
          </select></label>
          <label class="field">{{ draft.intent === 'fixed_sender' ? 'Amount you send' : 'Amount they need' }} ({{ draft.intent === 'fixed_sender' ? draft.currency : otherCurrency(draft.currency) }})
            <input name="amount" type="number" [(ngModel)]="draft.amount" required min="0.01" step="0.01">
          </label>
          <label class="field"><span>Spending limit ({{ draft.currency }}) <small>Optional</small></span><input name="budget" type="number" [(ngModel)]="draft.budget" min="0.01" step="0.01"></label>
          <button type="submit" class="primary" [disabled]="form.invalid">Compare quotes</button>
        </form>
      </section>
      <section class="comparison-results">
        <div class="section-head"><h2>Provider quotes</h2><span class="tag">Simulated</span></div>
        @if (result()?.data; as data) {
          <p class="comparison-context"><app-transfer-direction [currency]="submitted().currency" /> <strong>{{ submitted().amount | currency:amountCurrency() }}</strong></p>
          @for (quote of data.quotes; track quote.provider; let first = $first) {
            <article class="panel quote-card">
              <div class="quote-head"><h3>{{ quote.provider }}</h3>
                @if (quote.provider === preferredProvider()) { <span class="tag">Tracker preference</span> }
                @if (first) { <span class="tag">{{ submitted().intent === 'fixed_recipient' ? 'Lowest cost' : 'Most received' }}</span> }
              </div>
              <dl class="quote-grid">
                <div><dt>You pay</dt><dd>{{ quote.total_sender_cost | currency:submitted().currency }}</dd></div>
                <div><dt>They receive</dt><dd>{{ quote.recipient_amount | currency:otherCurrency(submitted().currency) }}</dd></div>
              </dl>
              <details class="disclosure"><summary>Fees, rate and delivery</summary>
                <p>{{ quote.transfer_fee | currency:submitted().currency }} fee · {{ quote.delivery_time }}</p>
                <p>{{ quote.effective_exchange_rate | number:'1.2-8' }} {{ otherCurrency(submitted().currency) }} per {{ submitted().currency }}, including fees</p>
                @if (submitted().budget !== null) { <p>{{ quote.within_budget ? 'Within your spending limit' : 'Above your spending limit' }}</p> }
              </details>
            </article>
          }
          <small>{{ data.disclaimer }} Reference feed {{ data.source }} ({{ data.observation_date }}).</small>
        } @else { <p role="status">{{ result()?.error ?? 'Loading simulated quotes…' }}</p> }
      </section>
    </div>
  `,
})
export class ProvidersComponent {
  private readonly service = inject(RatePilotService);
  private readonly route = inject(ActivatedRoute);
  readonly trackerId = signal<string | null>(null);
  readonly preferredProvider = computed(() => this.service.goals().find(goal => goal.id === this.trackerId())?.provider);
  readonly otherCurrency = otherCurrency;
  readonly currencies: Currency[] = ['INR', 'GBP'];
  draft: Comparison = { currency: 'GBP', intent: 'fixed_sender', amount: 1000, budget: null };
  readonly submitted = signal({ ...this.draft });
  readonly result = toSignal(toObservable(this.submitted).pipe(switchMap(request =>
    this.service.quotes(request.currency, request.intent, request.amount, request.budget).pipe(
      map(data => ({ data, error: '' })), catchError(() => of({ data: null, error: 'Quotes are unavailable. Try again.' })), startWith(null),
    ),
  )));

  constructor() {
    combineLatest([this.route.queryParamMap, toObservable(this.service.goals)]).pipe(
      map(([params, goals]) => goals.find(item => item.id === params.get('tracker'))),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    ).subscribe(goal => {
      this.trackerId.set(goal?.id ?? null);
      this.draft = goal ? { currency: goal.funding_currency, intent: goal.transfer_intent, amount: goal.amount, budget: goal.budget }
        : { currency: 'GBP', intent: 'fixed_sender', amount: 1000, budget: null };
      this.submitted.set({ ...this.draft });
    });
  }
  changeDirection(currency: Currency): void {
    this.draft.currency = currency;
    this.draft.intent = currency === 'GBP' ? 'fixed_sender' : 'fixed_recipient';
  }
  compare(form: NgForm): void { if (form.valid) this.submitted.set({ ...this.draft }); }
  amountCurrency(): Currency {
    const { currency, intent } = this.submitted();
    return intent === 'fixed_sender' ? currency : otherCurrency(currency);
  }
}
