import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideBell, LucideDynamicIcon } from '@lucide/angular';
import { RatePilotService } from '../ratepilot.service';

@Component({
  selector: 'app-alerts',
  imports: [DatePipe, RouterLink, LucideDynamicIcon],
  template: `
    <div class="page-heading"><h1>Notifications</h1><p>Rate targets and reminders for your payments.</p></div>
    <section class="panel alerts-panel">
      <div class="section-head">
        <h2>Inbox</h2><button class="secondary" (click)="service.markRead()" [disabled]="!service.unread()">Mark all as read</button>
      </div>
      @for (alert of service.alerts(); track alert.id) {
        <article class="alert-row" [class.unread]="!alert.read">
          <span class="goal-icon"><svg [lucideIcon]="bell" [size]="19" aria-hidden="true" /></span>
          <div><h3>{{ alert.title }}</h3><p>{{ alert.message }}</p><small>{{ alert.created | date:'d MMM y' }}</small></div>
          @if (!alert.read) { <button class="text-btn" (click)="service.markRead(alert.id)">Mark as read</button> }
        </article>
      } @empty { <p>No notifications yet.</p> }
      <details class="disclosure">
        <summary>Try a demo notification</summary>
        @if (!service.settings().inAppAlerts) { <p><a routerLink="/settings">Enable notifications in Settings</a></p> }
        <button class="secondary" (click)="service.triggerAlert()" [disabled]="!service.settings().inAppAlerts">Trigger demo alert</button>
      </details>
    </section>
  `,
})
export class AlertsComponent {
  readonly service = inject(RatePilotService);
  readonly bell = LucideBell;
}
