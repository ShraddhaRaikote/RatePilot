import { Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { RatePilotService } from '../ratepilot.service';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, ToggleSwitchModule],
  template: `
    <div class="page-heading"><h1>Settings</h1><p>Manage how RatePilot greets and notifies you.</p></div>
    <section class="panel narrow-panel">
      <h2>Profile and preferences</h2>
      <form #form="ngForm" (ngSubmit)="save(form)">
        <div class="form-grid">
          <label class="field">Display name<input name="name" [(ngModel)]="draft.name" (ngModelChange)="saved = false" required maxlength="80"></label>
        </div>
        <div class="preference-row"><div><label for="demo-alert-setting">In-app notifications</label><p>Get a notification when a tracker reaches your chosen rate.</p></div>
          <p-toggleswitch inputId="demo-alert-setting" name="alerts" [(ngModel)]="draft.inAppAlerts" (ngModelChange)="saved = false" /></div>
        <button type="submit" class="primary" [disabled]="form.invalid || !draft.name.trim()">Save settings</button>
        @if (saved) { <p role="status">Settings saved.</p> }
      </form>
      <p class="subtle">Your preferences are saved in this browser.</p>
    </section>
  `,
})
export class SettingsComponent {
  private readonly service = inject(RatePilotService);
  draft = { ...this.service.settings() };
  saved = false;

  save(form: NgForm): void {
    const name = this.draft.name.trim();
    if (form.invalid || !name) return;
    this.draft.name = name;
    this.service.saveSettings({ ...this.draft });
    const rate = this.service.rate()?.rate;
    if (rate) this.service.checkRateAlerts(rate);
    this.saved = true;
  }
}
