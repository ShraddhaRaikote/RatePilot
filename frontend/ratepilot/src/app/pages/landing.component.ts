import { Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideArrowLeftRight, LucideDynamicIcon, LucideMail } from '@lucide/angular';
import { AccountService } from '../account.service';

@Component({
  selector: 'app-landing',
  imports: [FormsModule, LucideDynamicIcon],
  template: `
    <div class="landing">
      <header class="landing-header">
        <span class="landing-brand"><svg [lucideIcon]="mark" [size]="21" />RatePilot.</span>
        <button type="button" class="landing-signin" [disabled]="account.busy()" (click)="emailInput.focus()">Sign in</button>
      </header>
      <section class="landing-hero">
        <div class="landing-copy">
          <h1>Plan your next<br> international payment.</h1>
          <p>Track payments between the UK and India. Sign in by email to keep your trackers with you.</p>
          <form #form="ngForm" class="landing-email" (ngSubmit)="send(form)">
            <label class="field" for="signin-email">Email address
              <input #emailInput id="signin-email" name="email" type="email" required email autocomplete="email" placeholder="you@example.com"
                [readOnly]="account.busy()" [(ngModel)]="email" (ngModelChange)="account.clearEmailFeedback()">
            </label>
            <button class="email-button" type="submit" [disabled]="form.invalid || account.busy()">
              <svg [lucideIcon]="mail" [size]="18" aria-hidden="true" />
              {{ account.busy() ? 'Sending…' : account.linkSent() ? 'Send another link' : 'Email me a sign-in link' }}
            </button>
          </form>
          @if (account.linkSent()) {
            <p class="landing-feedback" role="status">Check your inbox and open the sign-in link in this browser.</p>
          }
          <button type="button" class="landing-demo" (click)="demo()">Explore the local demo</button>
          @if (account.error()) { <p class="landing-error" role="alert">{{ account.error() }}</p> }
        </div>
        <div class="landing-art" aria-hidden="true"></div>
      </section>
    </div>
  `,
})
export class LandingComponent {
  readonly account = inject(AccountService);
  private readonly router = inject(Router);
  readonly mark = LucideArrowLeftRight;
  readonly mail = LucideMail;
  email = '';

  send(form: NgForm): void {
    if (form.valid) void this.account.sendMagicLink(this.email.trim());
  }

  demo(): void {
    this.account.startDemo();
    void this.router.navigateByUrl('/home');
  }
}
