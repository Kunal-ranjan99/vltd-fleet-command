import { IconComponent } from '../../shared/ui/icon.component';
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FleetService } from '../../core/services/fleet.service';

@Component({
  selector: 'app-mobile-tabs',
  standalone: true,
  imports: [IconComponent, CommonModule, RouterModule],
  templateUrl: './tabs.component.html',
})
export class MobileTabsComponent {
  fleet = inject(FleetService);
}
