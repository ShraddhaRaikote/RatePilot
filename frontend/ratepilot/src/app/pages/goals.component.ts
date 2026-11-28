import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideCalendarDays, LucideCalendarOff, LucideEllipsisVertical, LucideGraduationCap, LucideHandHeart, LucideHouse, LucideInfo, LucideDynamicIcon, LucidePlus, LucideScale, LucideWallet } from '@lucide/angular';
import { MenuItem } from 'primeng/api';
import { DialogModule } from 'primeng/dialog';
import { MenuModule } from 'primeng/menu';
import { combineLatest, map, switchMap } from 'rxjs';
import { Currency, Goal, otherCurrency, RatePilotService, TRANSFER_PROVIDERS } from '../ratepilot.service';
import { inr, todayAmount, trackerInsight } from '../tracker-format';
import { TransferDirectionComponent } from '../transfer-direction.component';

type Draft = Omit<Goal, 'amount'> & { amount: number | null };

@Component({
  selector: 'app-goals',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, LucideDynamicIcon, MenuModule, DialogModule, TransferDirectionComponent],
  template: `
    @if (embedded()) {
      <div class="quick-actions">
        <button type="button" [disabled]="!service.canEdit()" (click)="edit()"><span><svg [lucideIcon]="plus" [size]="20" /></span>New tracker</button>
        <a routerLink="/providers"><span><svg [lucideIcon]="scale" [size]="20" /></span>Compare</a>
        <a routerLink="/goals"><span><svg [lucideIcon]="wallet" [size]="20" /></span>All trackers</a>
      </div>
    }
    <section class="tracker-section">
      <div class="section-head">
        <div>
          @if (embedded()) { <h2>My trackers <small>{{ activeCount() }}</small></h2> } @else { <h1>My Trackers</h1> }
        </div>
        @if (embedded()) { <a class="see-all" routerLink="/goals">See all</a> }
        @else { <button class="primary" type="button" [disabled]="!service.canEdit()" (click)="edit()"><svg [lucideIcon]="plus" [size]="18" /> New Tracker</button> }
      </div>
      @if (!embedded()) {
        <div class="tabs" aria-label="Tracker status">
          <button type="button" [attr.aria-pressed]="!showArchived()" (click)="showArchived.set(false)">Active <span>{{ activeCount() }}</span></button>
          <button type="button" [attr.aria-pressed]="showArchived()" (click)="showArchived.set(true)">Archived <span>{{ service.goals().length - activeCount() }}</span></button>
        </div>
      }
      <p-menu #actions [model]="menuItems" [popup]="true" appendTo="body" />
      <div class="goal-grid">
        @for (goal of visibleGoals(); track goal.id) {
          @let estimate = plans()?.get(goal.id);
          <article class="goal-card">
            <div class="goal-top">
              <div class="goal-icon" [attr.data-category]="goal.category">
                <svg [lucideIcon]="categoryIcon(goal.category)" [size]="21" aria-hidden="true" />
              </div>
              <div class="goal-title"><h3>{{ goal.name }}</h3><app-transfer-direction [currency]="goal.funding_currency" /></div>
              <button type="button" class="dots icon-btn" [attr.aria-label]="'Actions for ' + goal.name" (click)="prepareMenu(goal); actions.toggle($event)">
                <svg [lucideIcon]="dots" [size]="21" aria-hidden="true" />
              </button>
            </div>
            <div class="goal-amount">
              <span>{{ goal.funding_currency === 'INR' ? 'Costs you today' : 'They receive today' }}</span>
              <strong>{{ estimate ? inr(todayAmount(goal, estimate)) : '—' }}</strong>
              @if (plans() && !estimate) { <small>Estimate unavailable</small> }
            </div>
            <div class="goal-meta">
              <p>{{ goal.transfer_intent === 'fixed_recipient' ? 'to pay' : 'when you send' }} <strong>{{ goal.amount | currency:amountCurrency(goal):'symbol':'1.0-2' }}</strong></p>
              @if (goal.provider) { <p>Preferred provider <strong>{{ goal.provider }}</strong></p> }
              @if (goal.deadline) {
                <span class="due-pill" [class.soon]="estimate && estimate.days_until_deadline <= 7"><svg [lucideIcon]="calendar" [size]="16" />Due {{ goal.deadline | date:'d MMM' }} @if (estimate && estimate.days_until_deadline > 0) { · {{ estimate.days_until_deadline }} {{ estimate.days_until_deadline === 1 ? 'day' : 'days' }} }</span>
              } @else {
                <span class="due-pill"><svg [lucideIcon]="calendarOff" [size]="16" />No deadline</span>
              }
            </div>
            <p class="insight"><svg [lucideIcon]="info" [size]="16" aria-hidden="true" />{{ insight(goal, service.rate()?.rate, estimate) }}</p>
            <a class="outlook-link" [routerLink]="['/goals', goal.id]">View payment outlook <svg [lucideIcon]="arrow" [size]="16" /></a>
          </article>
        } @empty {
          <div class="panel empty-state"><h3>{{ showArchived() ? 'No archived trackers' : 'No active trackers yet' }}</h3>
            <p>{{ showArchived() ? 'Archived payments will appear here.' : 'Add a payment to see what it might cost today.' }}</p>
          </div>
        }
        @if (!showArchived() && service.canEdit()) {
          <button class="add-card" type="button" (click)="edit()"><span><svg [lucideIcon]="plus" [size]="22" /></span>Add a tracker</button>
        }
      </div>
    </section>

    <p-dialog [header]="draft?.id ? 'Edit tracker' : 'New tracker'" [modal]="true" [draggable]="false" [resizable]="false"
      [visible]="!!draft" (visibleChange)="!$event && close()" styleClass="tracker-dialog" appendTo="body">
      @if (draft; as goal) {
        <form #form="ngForm" (ngSubmit)="save(form, goal)" class="tracker-form">
          <label class="field">Tracker name<input name="goalName" [(ngModel)]="goal.name" required maxlength="100" placeholder="e.g. University tuition" autofocus></label>
          <fieldset class="direction-field">
            <legend>Where is the money going?</legend>
            <div class="direction-choices">
              @for (currency of currencies; track currency) {
                <label [class.chosen]="goal.funding_currency === currency">
                  <input type="radio" name="funding" [value]="currency" [ngModel]="goal.funding_currency" (ngModelChange)="changeDirection(goal, $event)">
                  <app-transfer-direction [currency]="currency" />
                </label>
              }
            </div>
          </fieldset>
          <div class="form-grid">
            <label class="field">{{ goal.transfer_intent === 'fixed_recipient' ? 'They need' : 'You send' }} ({{ amountCurrency(goal) }})
              <input name="amount" type="number" [(ngModel)]="goal.amount" required min="0.01" step="0.01" placeholder="0.00">
            </label>
            <label class="field"><span>Pay by <small>Optional</small></span><input name="deadline" type="date" [(ngModel)]="goal.deadline"></label>
          </div>
          <label class="field"><span>Transfer provider <small>Optional</small></span>
            <select name="provider" [(ngModel)]="goal.provider">
              <option [ngValue]="null">No provider · reference rate only</option>
              @for (provider of providers; track provider) { <option [ngValue]="provider">{{ provider }}</option> }
            </select>
            <small>Provider estimates are simulated.</small>
            @if (!service.providerSync()) { <small>Provider choices currently save in this browser.</small> }
          </label>
          <details class="disclosure">
            <summary>Optional settings</summary>
            <div class="form-grid">
              <label class="field">Category<select name="category" [(ngModel)]="goal.category">
                <option value="">Automatic</option><option>Tuition</option><option>Accommodation</option><option>Living expenses</option><option>Family remittance</option><option>Other</option>
              </select></label>
              <label class="field">Amount type<select name="intent" [(ngModel)]="goal.transfer_intent">
                <option value="fixed_recipient">Recipient needs a set amount</option><option value="fixed_sender">I want to send a set amount</option>
              </select></label>
              <label class="field">Spending limit ({{ goal.funding_currency }})<input name="budget" type="number" [(ngModel)]="goal.budget" min="0.01" step="0.01"></label>
              <label class="field">Rate you planned for (₹ per £1)<input name="baseline" type="number" [(ngModel)]="goal.baseline_rate" min="0.000001" step="any"></label>
              <label class="field">Rate you’re hoping for (₹ per £1)<input name="target" type="number" [(ngModel)]="goal.target_rate" min="0.000001" step="any"></label>
            </div>
            <label class="field">Notes<textarea name="notes" [(ngModel)]="goal.notes" rows="2" maxlength="500"></textarea></label>
            <label class="check-label"><input name="notify" type="checkbox" [(ngModel)]="goal.rateAlert" [disabled]="!goal.target_rate"> Notify me here when the reference rate reaches my target</label>
          </details>
          <div class="modal-actions">
            <button type="button" class="secondary" (click)="close()">Cancel</button>
            <button type="submit" class="primary" [disabled]="form.invalid || !goal.name.trim()">{{ goal.id ? 'Save changes' : 'Create Tracker' }}</button>
          </div>
        </form>
      }
    </p-dialog>
    <p-dialog header="Delete tracker?" [modal]="true" [draggable]="false" [visible]="!!pendingDelete"
      (visibleChange)="!$event && (pendingDelete = null)" styleClass="tracker-dialog" appendTo="body">
      <p>“{{ pendingDelete?.name }}” will be removed from your trackers.</p>
      <div class="modal-actions"><button class="secondary" (click)="pendingDelete = null">Cancel</button>
        <button class="danger" (click)="deleteTracker()">Delete Tracker</button></div>
    </p-dialog>
  `,
})
export class GoalsComponent {
  readonly service = inject(RatePilotService);
  readonly embedded = input(false);
  readonly showArchived = signal(false);
  readonly visibleGoals = computed(() => this.service.goals().filter(goal => !!goal.archived === this.showArchived()));
  readonly activeCount = computed(() => this.service.goals().filter(goal => !goal.archived).length);
  readonly plans = toSignal(combineLatest([toObservable(this.visibleGoals), toObservable(this.service.refreshVersion)]).pipe(
    switchMap(([goals]) => this.service.plans(goals).pipe(map(results =>
      new Map(goals.map((goal, index) => [goal.id, results[index]]))))),
  ));
  readonly currencies: Currency[] = ['INR', 'GBP'];
  readonly providers = TRANSFER_PROVIDERS;
  readonly calendar = LucideCalendarDays;
  readonly dots = LucideEllipsisVertical;
  readonly calendarOff = LucideCalendarOff;
  readonly wallet = LucideWallet;
  readonly scale = LucideScale;
  readonly arrow = LucideArrowRight;
  readonly plus = LucidePlus;
  readonly info = LucideInfo;
  readonly todayAmount = todayAmount;
  readonly insight = trackerInsight;
  readonly inr = inr;
  menuItems: MenuItem[] = [];
  draft: Draft | null = null;
  pendingDelete: Goal | null = null;

  categoryIcon(category: string) {
    switch (category) {
      case 'Tuition': return LucideGraduationCap;
      case 'Accommodation': return LucideHouse;
      case 'Family remittance': return LucideHandHeart;
      default: return LucideWallet;
    }
  }

  amountCurrency(goal: Draft) {
    return goal.transfer_intent === 'fixed_sender' ? goal.funding_currency : otherCurrency(goal.funding_currency);
  }

  prepareMenu(goal: Goal): void {
    this.menuItems = [
      { label: 'Edit tracker', command: () => this.edit(goal) },
      { label: goal.archived ? 'Restore tracker' : 'Archive tracker', command: () => this.service.saveGoal({ ...goal, archived: !goal.archived }) },
      { label: 'Delete tracker', command: () => { this.pendingDelete = goal; } },
    ];
  }

  changeDirection(goal: Draft, currency: Currency): void {
    goal.funding_currency = currency;
    goal.transfer_intent = currency === 'INR' ? 'fixed_recipient' : 'fixed_sender';
  }

  edit(goal?: Goal): void {
    this.draft = goal ? { ...goal, provider: goal.provider ?? null } : {
      id: '', name: '', category: '', funding_currency: 'INR', transfer_intent: 'fixed_recipient',
      amount: null, budget: null, target_rate: null, baseline_rate: null, deadline: null, notes: '', provider: null,
    };
  }

  close(): void { this.draft = null; }

  save(form: NgForm, goal: Draft): void {
    const name = goal.name.trim();
    if (form.invalid || !name || !goal.amount) return;
    const old = this.service.goals().find(item => item.id === goal.id);
    const category = goal.category || (/tuition|university|course/i.test(name) ? 'Tuition'
      : /rent|housing|accommodation/i.test(name) ? 'Accommodation'
      : /family|parent|home/i.test(name) ? 'Family remittance' : 'Other');
    const updated = {
      ...goal, id: goal.id || crypto.randomUUID(), name, category, amount: goal.amount, deadline: goal.deadline || null,
      rateAlert: !!goal.target_rate && goal.rateAlert, alertMatched: old?.target_rate === goal.target_rate && old?.funding_currency === goal.funding_currency && !!old?.rateAlert && !!old?.alertMatched,
    };
    this.service.saveGoal(updated);
    const rate = this.service.rate()?.rate;
    if (rate) this.service.checkRateAlerts(rate);
    this.close();
  }

  deleteTracker(): void {
    if (this.pendingDelete) this.service.removeGoal(this.pendingDelete.id);
    this.pendingDelete = null;
  }
}
