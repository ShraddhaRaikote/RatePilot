import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { SupabaseClient, User } from '@supabase/supabase-js';

@Injectable({ providedIn: 'root' })
export class AccountService {
  client: SupabaseClient | null = null;
  private authConfig: { supabaseUrl: string; supabasePublishableKey: string } | null = null;
  readonly user = signal<User | null>(null);
  readonly userId = computed(() => this.user()?.id ?? null);
  readonly demo = signal(sessionStorage.getItem('ratepilot.demo') === 'true');
  readonly active = computed(() => !!this.user() || this.demo());
  readonly error = signal('');
  readonly googleBusy = signal(false);
  readonly ready = this.initialize();

  private async initialize(): Promise<void> {
    try {
      const response = await fetch(new URL('ratepilot-config.json', document.baseURI), { cache: 'no-store' });
      const config = await response.json();
      if (!config.supabaseUrl || !config.supabasePublishableKey) return;
      this.authConfig = config;
      const callback = new URLSearchParams(location.search);
      const { createClient } = await import('@supabase/supabase-js');
      this.client = createClient(config.supabaseUrl, config.supabasePublishableKey, { auth: { flowType: 'pkce' } });
      const { data, error } = await this.client.auth.getSession();
      if (error || callback.has('error') || callback.has('code') && !data.session) {
        this.error.set('Sign-in couldn’t finish. Try Google again in this browser.');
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

  async signInWithGoogle(): Promise<void> {
    if (this.googleBusy()) return;
    this.error.set('');
    this.googleBusy.set(true);
    try {
      await this.ready;
      if (!this.client || !this.authConfig) {
        this.error.set('Account sign-in is awaiting setup.');
        return;
      }
      const { supabaseUrl, supabasePublishableKey } = this.authConfig;
      const response = await fetch(new URL('/auth/v1/settings', supabaseUrl), {
        headers: { apikey: supabasePublishableKey }, cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not check sign-in providers');
      const settings = await response.json();
      if (settings.external?.google === false) {
        this.error.set('Google sign-in is awaiting setup. You can still explore the local demo.');
        return;
      }
      const { error } = await this.client.auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: document.baseURI },
      });
      if (error) throw error;
    } catch {
      this.error.set('Could not start Google sign-in. Please try again.');
    } finally {
      this.googleBusy.set(false);
    }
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
    this.error.set('');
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
