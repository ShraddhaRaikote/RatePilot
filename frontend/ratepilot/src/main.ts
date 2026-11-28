import 'zone.js';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Routes } from '@angular/router';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeuix/themes/aura';
import { AppComponent } from './app/app.component';
import { OverviewComponent } from './app/pages/overview.component';
import { GoalsComponent } from './app/pages/goals.component';
import { landingGuard, workspaceGuard } from './app/account.service';
import { LandingComponent } from './app/pages/landing.component';

const workspaceRoutes: Routes = [
  { path: 'home', component: OverviewComponent, title: 'Home | RatePilot' },
  { path: 'goals', pathMatch: 'full', component: GoalsComponent, title: 'My Trackers | RatePilot' },
  { path: 'goals/:id', loadComponent: () => import('./app/pages/tracker-detail.component').then(page => page.TrackerDetailComponent), title: 'Payment Outlook | RatePilot' },
  { path: 'market', loadComponent: () => import('./app/pages/market.component').then(page => page.MarketComponent), title: 'Exchange Rates | RatePilot' },
  { path: 'providers', loadComponent: () => import('./app/pages/providers.component').then(page => page.ProvidersComponent), title: 'Compare Transfers | RatePilot' },
  { path: 'alerts', loadComponent: () => import('./app/pages/alerts.component').then(page => page.AlertsComponent), title: 'Notifications | RatePilot' },
  { path: 'settings', loadComponent: () => import('./app/pages/settings.component').then(page => page.SettingsComponent), title: 'Settings | RatePilot' },
];
const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [landingGuard], component: LandingComponent, title: 'RatePilot | Plan international payments' },
  ...workspaceRoutes.map(route => ({ ...route, canActivate: [workspaceGuard] })),
  { path: 'partner-demo', loadComponent: () => import('./app/pages/partner-demo.component').then(page => page.PartnerDemoComponent), title: 'Partner Demo | RatePilot' },
  { path: '**', redirectTo: '' },
];
bootstrapApplication(AppComponent, { providers: [
  provideRouter(routes), provideAnimations(), provideHttpClient(),
  providePrimeNG({ theme: { preset: Aura, options: { darkModeSelector: '.app-dark' } } }),
] });
