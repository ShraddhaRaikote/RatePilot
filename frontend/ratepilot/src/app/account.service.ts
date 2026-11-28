import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { SupabaseClient, User } from '@supabase/supabase-js';

@Injectable({ providedIn: 'root' })
export class AccountService {
  client: SupabaseClient | null = null;
  readonly user = signal<User | null>(null);
  readonly userId = computed(() => this.user()?.id ?? null);
  readonly demo = signal(sessionStorage.getItem('ratepilot.demo') === 'true');
  readonly active = computed(() => !!this.user() || this.demo());
  readonly error = signal('');
  readonly busy = signal(false);
  readonly linkSent = signal(false);
  readonly ready = this.initialize();

  private async initialize(): Promise<void> {
    try {
      const response = await fetch(new URL('ratepilot-config.json', document.baseURI), { cache: 'no-store' });
      const config = await response.json();
      if (!config.supabaseUrl || !config.supabasePublishableKey) return;
      const callback = new URLSearchParams(location.search);
      const { createClient } = await import('@supabase/supabase-js');
      this.client = createClient(config.supabaseUrl, config.supabasePublishableKey, { auth: { flowType: 'pkce' } });
      const { data, error } = await this.client.auth.getSession();
      if (error || callback.has('error') || callback.has('code') && !data.session) {
        this.error.set('This sign-in link could not be used. Request a new link and open it in the same browser.');
      }
      this.user.set(data.session?.user ?? null);
      this.client.auth.onAuthStateChange((_event, session) => {
        this.user.set(session?.user ?? null);
        if (session) this.endDemo();
      });
    } catch {
      this.error.set('Account settings could not be loaded.');
    }
  }

  async sendMagicLink(email: string): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    this.linkSent.set(false);
    this.busy.set(true);
    try {
      await this.ready;
      if (!this.client) {
        this.error.set('Email sign-in is awaiting setup. You can explore the local demo.');
        return;
      }
      const { error } = await this.client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: document.baseURI, shouldCreateUser: true },
      });
      if (error) {
        if (error.code === 'over_email_send_rate_limit' || error.status === 429) {
          this.error.set('Too many sign-in links were requested. Wait before trying again.');
        } else if (error.code === 'email_address_not_authorized') {
          this.error.set('This address can’t receive sign-in emails yet. Use an email on the project’s Supabase team.');
        } else {
          this.error.set('Could not send the sign-in link. Check your email address and try again.');
        }
        return;
      }
      this.linkSent.set(true);
    } catch {
      this.error.set('Could not send the sign-in link. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  clearEmailFeedback(): void {
    this.linkSent.set(false);
    this.error.set('');
  }

  startDemo(): void {
    sessionStorage.setItem('ratepilot.demo', 'true');
    this.demo.set(true);
  }

  private endDemo(): void {
    sessionStorage.removeItem('ratepilot.demo');
    this.demo.set(false);
  }

  async signOut(): Promise<boolean> {
    if (this.user() && this.client) {
      const { error } = await this.client.auth.signOut({ scope: 'local' });
      if (error) { this.error.set('Could not sign out. Please try again.'); return false; }
      this.user.set(null);
    }
    this.endDemo();
    this.clearEmailFeedback();
    return true;
  }
}

export const workspaceGuard: CanActivateFn = async () => {
  const account = inject(AccountService);
  const router = inject(Router);
  await account.ready;
  return account.active() || router.createUrlTree(['/']);
};

export const landingGuard: CanActivateFn = async () => {
  const account = inject(AccountService);
  const router = inject(Router);
  await account.ready;
  return account.active() ? router.createUrlTree(['/home']) : true;
};
