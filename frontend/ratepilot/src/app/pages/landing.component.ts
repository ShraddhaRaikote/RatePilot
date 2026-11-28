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
        <button type="button" class="landing-signin" [disabled]="account.signingIn()" (click)="emailInput.focus()">Sign in</button>
      </header>
      <section class="landing-hero">
        <div class="landing-copy">
          <h1>Plan your next<br> international payment.</h1>
          <p>Track payments between the UK and India. Sign in to keep your trackers with you.</p>
          <button class="provider-button" type="button" [disabled]="account.signingIn()" (click)="account.signInWithGoogle()">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#4285f4" d="M43.6 24.5c0-1.5-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.5 6.1-8.7 6.1-14.9z"/>
              <path fill="#34a853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5A12.3 12.3 0 0 1 12.4 28H5.6v5.2A20 20 0 0 0 24 44z"/>
              <path fill="#fbbc05" d="M12.4 28a12 12 0 0 1 0-8V14.8H5.6a20 20 0 0 0 0 18.4z"/>
              <path fill="#ea4335" d="M24 12c3 0 5.6 1 7.6 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.6 14.8l6.8 5.2A12 12 0 0 1 24 12z"/>
            </svg>
            {{ account.googleBusy() ? 'Opening Google…' : 'Continue with Google' }}
          </button>
          <form #form="ngForm" class="landing-email" (ngSubmit)="send(form)">
            <label class="field" for="signin-email">Email address
              <input #emailInput id="signin-email" name="email" type="email" required email autocomplete="email" placeholder="you@example.com"
                [readOnly]="account.signingIn()" [(ngModel)]="email" (ngModelChange)="account.clearEmailFeedback()">
            </label>
            <button class="email-button" type="submit" [disabled]="form.invalid || account.signingIn()">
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
