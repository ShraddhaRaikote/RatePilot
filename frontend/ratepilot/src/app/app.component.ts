import { Component, inject } from '@angular/core';
import { computed, effect } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideBell, LucideDynamicIcon, LucideSend, LucidePresentation } from '@lucide/angular';
import { MenuItem } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { RatePilotService } from './ratepilot.service';
import { AccountService } from './account.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideDynamicIcon, MenuModule],
  template: `
    @if (account.active()) {
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" routerLink="/" aria-label="RatePilot home">
          <span class="brand-mark"><svg [lucideIcon]="mark" [size]="21" aria-hidden="true" /></span>RatePilot
        </a>
        <nav aria-label="Main navigation">
          <a routerLink="/home" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{exact:true}">Home</a>
          <a routerLink="/goals" routerLinkActive="active" ariaCurrentWhenActive="page">My Trackers</a>
          <a routerLink="/providers" routerLinkActive="active" ariaCurrentWhenActive="page">Compare Transfers</a>
        </nav>
        <div class="header-actions">
          <a class="partner-link" routerLink="/partner-demo" aria-label="Partner Demo"><svg [lucideIcon]="partner" [size]="17" /><span>Partner Demo</span></a>
          <a class="icon-btn bell" routerLink="/alerts" [attr.aria-label]="'Notifications, ' + service.unread() + ' unread'">
            <svg [lucideIcon]="bell" [size]="20" aria-hidden="true" />
            @if (service.unread()) { <span aria-hidden="true">{{ service.unread() }}</span> }
          </a>
          <p-menu #profile [model]="profileLinks()" [popup]="true" appendTo="body" />
          <button type="button" class="profile-btn" aria-label="Profile menu" (click)="profile.toggle($event)">
            <span class="avatar">{{ service.initials() }}</span>
          </button>
        </div>
      </div>
    </header>
    }
    <main class="page-frame" id="main-content">
      @if (account.active()) {
        @if (service.error()) { <p role="alert" class="notice">{{ service.error() }} <button (click)="service.refresh()" class="text-btn">Retry</button></p> }
        @else if (service.rate()?.stale) { <p role="status" class="notice">Frankfurter is temporarily unavailable. Estimates use the last published rate available to RatePilot. <button (click)="service.refresh()" class="text-btn">Refresh</button></p> }
        @if (service.storageError()) { <p role="alert" class="notice">{{ service.storageError() }}</p> }
        @if (service.cloudError()) { <p role="alert" class="notice">{{ service.cloudError() }} <button class="text-btn" (click)="service.retryCloud()">Retry sync</button></p> }
        @if (service.cloudLoading()) { <p role="status" class="notice">Loading your account trackers…</p> }
        @if (service.unsynced() && !service.cloudError()) { <p role="status" class="notice">Saving your tracker changes…</p> }
        @if (account.error()) { <p role="alert" class="notice">{{ account.error() }}</p> }
      }
      <router-outlet />
    </main>
  `,
})
export class AppComponent {
  readonly account = inject(AccountService);
  private readonly router = inject(Router);
  readonly service = inject(RatePilotService);
  readonly mark = LucideSend;
  readonly bell = LucideBell;
  readonly partner = LucidePresentation;
  readonly profileLinks = computed<MenuItem[]>(() => [{ label: 'Settings', routerLink: '/settings' }, {
    label: this.account.user() ? 'Sign out' : 'Exit demo',
    disabled: this.service.unsynced() > 0,
    command: () => void this.exit(),
  }]);

  constructor() {
    effect(() => {
      if (!this.account.active() && this.router.url.split('?')[0] !== '/') void this.router.navigateByUrl('/');
    });
  }

  private async exit(): Promise<void> {
    if (this.service.unsynced()) return;
    if (await this.account.signOut()) await this.router.navigateByUrl('/');
  }
}
