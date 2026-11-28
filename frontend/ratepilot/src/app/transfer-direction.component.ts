import { Component, input } from '@angular/core';
import { LucideArrowRight, LucideDynamicIcon } from '@lucide/angular';
import { Currency } from './ratepilot.service';

@Component({
  selector: 'app-transfer-direction',
  imports: [LucideDynamicIcon],
  template: `
    <span class="direction">
      <span class="country"><span class="flag" [class.uk]="currency() === 'GBP'" aria-hidden="true"></span>{{ currency() === 'GBP' ? 'UK' : 'India' }}</span>
      <svg [lucideIcon]="arrow" [size]="14" aria-hidden="true" />
      <span class="country"><span class="flag" [class.uk]="currency() === 'INR'" aria-hidden="true"></span>{{ currency() === 'GBP' ? 'India' : 'UK' }}</span>
    </span>
  `,
})
export class TransferDirectionComponent {
  readonly currency = input.required<Currency>();
  readonly arrow = LucideArrowRight;
}
